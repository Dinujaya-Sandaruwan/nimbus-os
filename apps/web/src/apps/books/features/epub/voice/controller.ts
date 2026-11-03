/**
 * Read aloud's running state: which voice is talking, where in the chapter it has got
 * to, and what the page shows of that. Natural and system voices share it, and either
 * can take over from the other at the current sentence.
 */
import type { EpubBook } from '../../../shared/epub/book';
import { nodeAt } from '../../../shared/epub/locator';
import { usePrefs } from '../../../shared/prefs';
import type { BookFrame } from '../frame';
import { chunkIndexAt, chunksFrom, type SpokenChunk } from '../speech';
import type { BookView, Target } from '../view';

import { naturalVoices, type Download } from './neural';
import { Narrator } from './narrator';
import { GaplessPlayer } from './playback';
import { Speaker } from './system';
import { naturalVoiceSpeaks } from './voices';

export type AloudPhase = 'preparing' | 'waiting' | 'speaking';
export type AloudEngine = 'natural' | 'system';

export interface AloudState {
  playing: boolean;
  paused: boolean;
  phase: AloudPhase;
  download: Download | null;
  engine: AloudEngine;
  notice: string | null;
}

interface Deps {
  book: Pick<EpubBook, 'language' | 'neighbour'>;
  view: () => BookView | null;
  go: (target: Target) => Promise<void>;
}

const IDLE: AloudState = {
  playing: false,
  paused: false,
  phase: 'preparing',
  download: null,
  engine: 'natural',
  notice: null,
};

const PROGRESS_MS = 100;
/** Roughly how fast system voices talk, which only say when sentences start. */
const SYSTEM_CHARS_PER_SECOND = 14;

const LOAD_FAILED = "The natural voice couldn't load, so a system voice is reading instead.";
const TOO_SLOW = "This machine can't run the natural voice fast enough, so a system voice is reading instead.";
const BROKE = 'The natural voice stopped working, so a system voice is reading instead.';
const ENGLISH_ONLY = 'Natural voices only speak English, so a system voice is reading this book.';

export class AloudController {
  private state: AloudState = IDLE;
  private readonly listeners = new Set<() => void>();
  /** Goes up whenever what's being read is abandoned, so late results can be ignored. */
  private session = 0;
  private context: AudioContext | null = null;
  private narrator: Narrator<SpokenChunk> | null = null;
  private speaker: Speaker | null = null;
  private frame: BookFrame | null = null;
  private chunks: SpokenChunk[] = [];
  private index = 0;
  /** A natural voice failed here, so don't try again until asked to. */
  private fellBack = false;
  private follow: { timer: ReturnType<typeof setTimeout> | undefined; left: number; startedAt: number; run: () => void } | null = null;
  private lastProgress = 0;

  constructor(private readonly deps: Deps) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): AloudState => this.state;

  private update(change: Partial<AloudState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }

  private chosenEngine(): AloudEngine {
    return usePrefs.getState().speechEngine === 'natural' &&
      !this.fellBack &&
      naturalVoiceSpeaks(this.deps.book.language) &&
      typeof AudioContext !== 'undefined'
      ? 'natural'
      : 'system';
  }

  // ---- Starting and stopping ----

  /** Starts from the place in view. Must run inside a click, which lets audio begin. */
  start = (): void => {
    const view = this.deps.view();
    const location = view?.location();
    const frame = location ? view?.frameFor(location.spine) : null;
    if (!location || !frame) return;
    this.session++;
    this.narrator?.stop();
    this.speaker?.stop();
    this.setChapter(frame);
    const node = nodeAt(frame.doc.body, location.path);
    this.index = chunkIndexAt(this.chunks, node ?? null, node ? location.offset : 0);
    this.begin();
  };

  private setChapter(frame: BookFrame): void {
    if (this.frame && this.frame !== frame) this.frame.paint('nb-speech', []);
    this.frame = frame;
    this.chunks = chunksFrom(frame.leaves(), 0, 0, frame.doc);
  }

  /** Sets the chosen voice going at the current sentence, loading it first if it must. */
  private begin(): void {
    const session = this.session;
    const engine = this.chosenEngine();
    const wantedNatural = usePrefs.getState().speechEngine === 'natural';
    const notice =
      engine === 'system' && wantedNatural && !naturalVoiceSpeaks(this.deps.book.language)
        ? ENGLISH_ONLY
        : this.fellBack
          ? this.state.notice
          : null;
    this.update({ playing: true, paused: false, phase: 'preparing', engine, notice, download: null });
    if (engine === 'system') {
      this.talk();
      return;
    }
    // Created here, not when loaded, because browsers only allow it during a click.
    this.context ??= new AudioContext({ latencyHint: 'playback' });
    void this.context.resume();
    naturalVoices
      .load((download) => {
        if (session !== this.session) return;
        const now = performance.now();
        if (now - this.lastProgress < PROGRESS_MS && download.loaded < download.total) return;
        this.lastProgress = now;
        this.update({ download });
      })
      .then(
        () => {
          if (session !== this.session) return;
          this.update({ download: null });
          this.talk();
        },
        () => {
          if (session !== this.session) return;
          this.fallBack(LOAD_FAILED);
        },
      );
  }

  /** The voice is ready: read from the current sentence. */
  private talk(): void {
    if (this.chunks.length === 0) {
      this.chapterEnded();
      return;
    }
    const prefs = usePrefs.getState();
    if (this.state.engine === 'natural') {
      this.update({ phase: 'waiting' });
      this.ensureNarrator().start(this.chunks, this.index, {
        voice: prefs.naturalVoice,
        speed: prefs.speechRate,
      });
    } else {
      this.update({ phase: 'waiting' });
      this.ensureSpeaker().start(this.chunks, this.index, {
        rate: prefs.speechRate,
        voice: prefs.speechVoice,
        lang: this.deps.book.language,
      });
    }
  }

  private ensureNarrator(): Narrator<SpokenChunk> {
    if (this.narrator) return this.narrator;
    const context = this.context ?? new AudioContext({ latencyHint: 'playback' });
    this.context = context;
    this.narrator = new Narrator<SpokenChunk>(
      (text, { voice, speed }) => naturalVoices.speak(text, voice, speed),
      new GaplessPlayer(context),
      {
        onChunk: (chunk, index, seconds) => {
          this.heard(chunk, index, seconds);
        },
        onEnd: () => {
          this.chapterEnded();
        },
        onWaiting: (waiting) => {
          if (this.state.playing && !this.state.paused) {
            this.update({ phase: waiting ? 'waiting' : 'speaking' });
          }
        },
        onSlow: () => {
          this.fallBack(TOO_SLOW);
        },
        onError: () => {
          this.fallBack(BROKE);
        },
      },
    );
    return this.narrator;
  }

  private ensureSpeaker(): Speaker {
    this.speaker ??= new Speaker(
      (chunk, index) => {
        this.heard(chunk, index, 0);
      },
      () => {
        this.chapterEnded();
      },
    );
    return this.speaker;
  }

  private fallBack(message: string): void {
    this.session++;
    this.fellBack = true;
    this.narrator?.stop();
    naturalVoices.cancelAll();
    this.update({ notice: message, engine: 'system', download: null });
    this.talk();
  }

  // ---- Following along on the page ----

  private heard(chunk: SpokenChunk, index: number, seconds: number): void {
    const frame = this.frame;
    if (!frame) return;
    this.index = index;
    if (this.state.phase !== 'speaking') this.update({ phase: 'speaking' });
    frame.paint('nb-speech', [chunk.range]);
    this.clearFollow();
    const shown = this.deps.view()?.reveal(frame, chunk.range, 0);
    if (shown === false) {
      // The reader has gone somewhere else, so the voice goes there too.
      this.start();
      return;
    }
    this.followAcrossPages(frame, chunk, seconds);
  }

  /** A sentence running over onto the next page turns it when the voice gets there. */
  private followAcrossPages(frame: BookFrame, chunk: SpokenChunk, seconds: number): void {
    const view = this.deps.view();
    const rects = chunk.range.getClientRects();
    const first = rects[0];
    if (!view || !first) return;
    const page = view.pageOf(frame, first);
    let crossing = 1;
    for (; crossing < rects.length; crossing++) {
      const rect = rects[crossing];
      if (rect && view.pageOf(frame, rect) !== page) break;
    }
    if (crossing >= rects.length) return;
    const along = crossing / rects.length;
    const estimate = seconds > 0 ? seconds : chunk.text.length / (SYSTEM_CHARS_PER_SECOND * usePrefs.getState().speechRate);
    this.follow = {
      timer: undefined,
      left: along * estimate * 1000,
      startedAt: 0,
      run: () => {
        this.follow = null;
        this.deps.view()?.reveal(frame, chunk.range, along);
      },
    };
    this.armFollow();
  }

  private armFollow(): void {
    const follow = this.follow;
    if (!follow) return;
    follow.startedAt = performance.now();
    follow.timer = setTimeout(follow.run, follow.left);
  }

  private holdFollow(): void {
    const follow = this.follow;
    if (!follow) return;
    clearTimeout(follow.timer);
    follow.left = Math.max(0, follow.left - (performance.now() - follow.startedAt));
  }

  private clearFollow(): void {
    if (this.follow) clearTimeout(this.follow.timer);
    this.follow = null;
  }

  private chapterEnded(): void {
    const session = ++this.session;
    const finished = this.frame?.spine;
    const next = finished === undefined ? null : this.deps.book.neighbour(finished, 1);
    this.clearFollow();
    this.frame?.paint('nb-speech', []);
    if (next === null) {
      this.stop();
      return;
    }
    this.update({ phase: 'waiting' });
    void this.deps.go({ spine: next }).then(() => {
      if (session !== this.session) return;
      const frame = this.deps.view()?.frameFor(next);
      if (!frame) {
        this.stop();
        return;
      }
      this.setChapter(frame);
      this.index = 0;
      this.talk();
    });
  }

  // ---- Controls ----

  togglePause = (): void => {
    if (!this.state.playing || this.state.phase === 'preparing') return;
    const paused = !this.state.paused;
    if (paused) this.holdFollow();
    else this.armFollow();
    if (this.state.engine === 'natural') {
      if (paused) this.narrator?.pause();
      else this.narrator?.resume();
    } else if (paused) {
      this.speaker?.pause();
    } else {
      this.speaker?.resume();
    }
    this.update({ paused });
  };

  /** Moves by sentences. Going past the chapter's end carries on into the next. */
  skip = (by: number): void => {
    if (!this.state.playing) return;
    const target = Math.max(0, this.index + by);
    if (target >= this.chunks.length) {
      this.session++;
      this.narrator?.stop();
      this.speaker?.stop();
      naturalVoices.cancelAll();
      this.chapterEnded();
      return;
    }
    this.index = target;
    this.restart();
  };

  /** Speeds and voices apply from the current sentence, dropping what was buffered. */
  restart = (): void => {
    if (!this.state.playing) return;
    this.session++;
    this.narrator?.stop();
    this.speaker?.stop();
    naturalVoices.cancelAll();
    this.begin();
  };

  /** The reader asked for a voice themselves, which gives the natural voices another chance. */
  chooseEngine = (): void => {
    this.fellBack = false;
    this.update({ notice: null });
    this.restart();
  };

  stop = (): void => {
    this.session++;
    this.clearFollow();
    this.narrator?.stop();
    this.speaker?.stop();
    naturalVoices.cancelAll();
    naturalVoices.release();
    this.frame?.paint('nb-speech', []);
    this.frame = null;
    this.update({ playing: false, paused: false, download: null });
  };

  dispose(): void {
    this.stop();
    const context = this.context;
    this.context = null;
    // After the fade out of whatever was playing.
    setTimeout(() => {
      void context?.close();
    }, 80);
  }
}
