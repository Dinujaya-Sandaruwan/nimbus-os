/**
 * Keeps a voice talking: synthesizes sentences ahead of the one being heard, hands
 * them to the player, and reports each one when its audio actually starts.
 */
import { trimSilence, type AudioClip, type GaplessPlayer } from './playback';

export interface NarratedChunk {
  text: string;
  endsBlock: boolean;
}

export interface VoiceChoice {
  voice: string;
  speed: number;
}

export type Synthesize = (text: string, choice: VoiceChoice) => Promise<AudioClip>;

export interface NarratorEvents<Chunk> {
  /** A sentence has started reaching the listener. */
  onChunk: (chunk: Chunk, index: number, seconds: number) => void;
  /** The last sentence has finished. */
  onEnd: () => void;
  /** The listener is waiting for audio, or has stopped waiting. */
  onWaiting: (waiting: boolean) => void;
  /** This machine can't synthesize as fast as it speaks. */
  onSlow: () => void;
  onError: (error: unknown) => void;
}

/** How much audio to keep in hand. */
export const BUFFER_AHEAD = 18;
/** Silence between sentences and paragraphs at normal speed. Clips are trimmed, so this is nearly all of it. */
const SENTENCE_GAP = 0.28;
const BLOCK_GAP = 0.62;
/** Talking only starts with this much in hand, so a short first sentence can't run out before the second is ready. */
export const START_BUFFER = 2.5;
const TICK_MS = 50;
/** The first sentence is ignored in judging speed, since it also warms the model up. */
const WARM_UP = 1;
const SLOW_SAMPLES = 3;
const SLOW_RATIO = 1.05;
const HOPELESS_RATIO = 3;

interface Clock {
  now: () => number;
  every: (run: () => void, ms: number) => () => void;
}

const REAL_CLOCK: Clock = {
  now: () => performance.now() / 1000,
  every: (run, ms) => {
    const timer = setInterval(run, ms);
    return () => {
      clearInterval(timer);
    };
  },
};

export class Narrator<Chunk extends NarratedChunk> {
  private run = 0;
  private chunks: Chunk[] = [];
  private choice: VoiceChoice = { voice: '', speed: 1 };
  /** The next sentence to synthesize. */
  private next = 0;
  private lastGap = 0;
  /** Sentences ready but not yet started, while there's too little to begin with. */
  private held: (() => void)[] = [];
  private heldSeconds = 0;
  private waiting = false;
  private pumping = false;
  private paused = false;
  private stopTicking: (() => void) | null = null;
  private samples = 0;
  private synthSeconds = 0;
  private audioSeconds = 0;
  private slowReported = false;
  /** The sentence being heard. */
  current = -1;

  constructor(
    private readonly synthesize: Synthesize,
    private readonly player: GaplessPlayer,
    private readonly events: NarratorEvents<Chunk>,
    private readonly clock: Clock = REAL_CLOCK,
  ) {}

  start(chunks: Chunk[], from: number, choice: VoiceChoice): void {
    this.halt();
    const run = this.run;
    this.chunks = chunks;
    this.choice = choice;
    this.next = from;
    this.lastGap = 0;
    this.current = from - 1;
    this.setWaiting(true);
    if (from >= chunks.length) {
      this.setWaiting(false);
      this.events.onEnd();
      return;
    }
    this.stopTicking = this.clock.every(() => {
      this.tick(run);
    }, TICK_MS);
    this.pump(run);
  }

  /** One pass of the timer. Tests call it directly. */
  private tick(run: number): void {
    if (run !== this.run) return;
    this.player.tick();
    if (run !== this.run || this.paused) return;
    this.setWaiting(this.player.idle && this.next < this.chunks.length);
    this.pump(run);
  }

  private pump(run: number): void {
    if (this.pumping || this.next >= this.chunks.length || this.player.ahead >= BUFFER_AHEAD) return;
    this.pumping = true;
    void this.synthesizeNext(run).finally(() => {
      if (run === this.run) this.pumping = false;
    });
  }

  private async synthesizeNext(run: number): Promise<void> {
    const index = this.next;
    const chunk = this.chunks[index];
    if (!chunk) return;
    const started = this.clock.now();
    let clip: AudioClip;
    try {
      clip = trimSilence(await this.synthesize(chunk.text, this.choice));
    } catch (error) {
      if (run === this.run) this.events.onError(error);
      return;
    }
    if (run !== this.run) return;
    this.next = index + 1;
    this.judge(this.clock.now() - started, clip.samples.length / clip.sampleRate);
    if (run !== this.run) return;
    const gap = this.lastGap;
    this.lastGap = (chunk.endsBlock ? BLOCK_GAP : SENTENCE_GAP) / this.choice.speed;
    this.held.push(() => {
      this.player.schedule(clip, {
        gap,
        onStart: () => {
          if (run !== this.run) return;
          this.current = index;
          this.events.onChunk(chunk, index, clip.samples.length / clip.sampleRate);
        },
        onEnded: () => {
          if (run === this.run && index === this.chunks.length - 1) this.finish();
        },
      });
    });
    this.heldSeconds += clip.samples.length / clip.sampleRate;
    this.release();
  }

  /** Starts what's held once there's enough, or straight away if the voice is already talking. */
  private release(): void {
    const enough = this.heldSeconds >= START_BUFFER || this.next >= this.chunks.length || !this.player.idle;
    if (!enough) return;
    for (const schedule of this.held) schedule();
    this.held = [];
    this.heldSeconds = 0;
  }

  private judge(synth: number, audio: number): void {
    this.samples++;
    if (this.samples <= WARM_UP || this.slowReported) return;
    this.synthSeconds += synth;
    this.audioSeconds += audio;
    const ratio = this.synthSeconds / Math.max(this.audioSeconds, 0.01);
    const counted = this.samples - WARM_UP;
    const hopeless = ratio > HOPELESS_RATIO;
    const falling = counted >= SLOW_SAMPLES && ratio > SLOW_RATIO && this.player.underruns > 0;
    if (hopeless || falling) {
      this.slowReported = true;
      this.events.onSlow();
    }
  }

  private finish(): void {
    this.halt();
    this.events.onEnd();
  }

  private setWaiting(waiting: boolean): void {
    if (waiting === this.waiting) return;
    this.waiting = waiting;
    this.events.onWaiting(waiting);
  }

  /** Synthesis speed so far, in seconds of work per second of speech. */
  get ratio(): number {
    return this.synthSeconds / Math.max(this.audioSeconds, 0.01);
  }

  pause(): void {
    this.paused = true;
    this.player.pause();
  }

  resume(): void {
    this.paused = false;
    this.player.resume();
  }

  /** Stops talking and drops the buffered audio. */
  stop(): void {
    this.halt();
  }

  private halt(): void {
    this.run++;
    this.pumping = false;
    this.stopTicking?.();
    this.stopTicking = null;
    this.held = [];
    this.heldSeconds = 0;
    this.player.clear();
    if (this.paused) this.player.resume();
    this.paused = false;
    this.setWaiting(false);
  }
}
