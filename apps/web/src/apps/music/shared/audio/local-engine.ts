/**
 * The engine for files on the guest's disk. It runs two decks so a song can
 * fade into the next one, and when crossfade is off it starts the next song
 * right as the last one stops. That is near-gapless rather than sample-exact:
 * timers and element start-up leave a few milliseconds that only decoding both
 * files into Web Audio buffers would remove.
 */
import type { EngineEvents, LoadRequest, PlayerEngine, Track } from '@/stores/player';
import { fs } from '@/system/fs';
import { typeOfName } from '@/system/fs/types';

import { useMusicStore } from '../store';

import { audioGraph, type AudioGraph } from './graph';

/** Start preparing the next song this many seconds before the end. */
const PREPARE_AHEAD = 30;
/** Hand over this close to the end when running songs together without a fade. */
const GAPLESS_LEAD = 0.35;

export interface Fader {
  /** Moves to `value` over `seconds`, along an equal-power curve when asked. */
  ramp: (value: number, seconds: number, curve?: 'in' | 'out') => void;
  set: (value: number) => void;
}

/** What the engine needs from the outside, so tests can stand in for it. */
export interface LocalEngineDeps {
  createElement: () => HTMLAudioElement;
  read: (path: string) => Promise<Uint8Array<ArrayBuffer>>;
  /** Where the server plays a song from, for a song that came in a pack. */
  streamUrl: (path: string) => Promise<string | null>;
  /** A fader for the element, or null when it just uses the element's volume. */
  faderFor: (element: HTMLAudioElement) => Fader | null;
  /** Lets sound out; called inside the click that asked for it. */
  wake: () => void;
  setMaster: (volume: number) => boolean;
  crossfade: () => number;
  gapless: () => boolean;
  schedule: (callback: () => void, ms: number) => () => void;
}

interface Deck {
  element: HTMLAudioElement;
  fader: Fader | null;
  url: string | null;
  /** The song loaded on this deck. */
  track: Track | null;
}

export function equalPowerCurve(direction: 'in' | 'out', steps = 32): Float32Array {
  const curve = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    curve[i] = direction === 'in' ? Math.sin((t * Math.PI) / 2) : Math.cos((t * Math.PI) / 2);
  }
  return curve;
}

function graphFader(graph: AudioGraph, element: HTMLAudioElement): Fader {
  const gain = graph.connect(element);
  return {
    set: (value) => {
      gain.gain.cancelScheduledValues(0);
      gain.gain.value = value;
    },
    ramp: (value, seconds, curve) => {
      const now = graph.context.currentTime;
      gain.gain.cancelScheduledValues(0);
      if (curve) {
        gain.gain.setValueCurveAtTime(equalPowerCurve(curve), now, Math.max(0.01, seconds));
      } else {
        gain.gain.setTargetAtTime(value, now, Math.max(0.005, seconds / 3));
      }
    },
  };
}

export function browserDeps(): LocalEngineDeps {
  return {
    createElement: () => {
      const element = new Audio();
      element.preload = 'auto';
      return element;
    },
    read: (path) => fs.read(path),
    streamUrl: (path) => fs.streamUrl(path).catch(() => null),
    faderFor: (element) => {
      const graph = audioGraph();
      return graph ? graphFader(graph, element) : null;
    },
    wake: () => {
      const graph = audioGraph();
      if (graph && graph.context.state !== 'running') void graph.context.resume();
    },
    setMaster: (volume) => {
      const graph = audioGraph();
      graph?.setMaster(volume);
      return graph !== null;
    },
    crossfade: () => useMusicStore.getState().crossfade,
    gapless: () => useMusicStore.getState().gapless,
    schedule: (callback, ms) => {
      const timer = setTimeout(callback, ms);
      return () => clearTimeout(timer);
    },
  };
}

export function createLocalEngine(deps: LocalEngineDeps = browserDeps()): PlayerEngine {
  let events: EngineEvents | null = null;
  let decks: [Deck, Deck] | null = null;
  /** Which deck the listener is hearing. */
  let active = 0;
  /** Bumped on every load so a slow read cannot start a song that was skipped. */
  let token = 0;
  let rate = 1;
  let volume = 1;
  /** Between asking for a song and hearing it, pauses are the old song being put away. */
  let starting = false;
  /** A deck still fading out, and how to cut that short. */
  let cancelFade: (() => void) | null = null;
  /** The handover to the next song is under way for the current one. */
  let handedOver = false;
  let preparing: { path: string; done: Promise<boolean> } | null = null;
  let cancelStart: (() => void) | null = null;
  /** Starts the next song right now, when one is waiting for this one to end. */
  let startPlanned: (() => void) | null = null;

  const allDecks = (): [Deck, Deck] => {
    if (decks) return decks;
    decks = [makeDeck(0), makeDeck(1)];
    deps.setMaster(volume);
    return decks;
  };

  const current = (): Deck => (active === 0 ? allDecks()[0] : allDecks()[1]);
  const other = (): Deck => (active === 0 ? allDecks()[1] : allDecks()[0]);

  function makeDeck(index: number): Deck {
    const element = deps.createElement();
    const deck: Deck = { element, fader: deps.faderFor(element), url: null, track: null };
    element.volume = deck.fader ? 1 : volume;
    const isActive = () => index === active;
    element.addEventListener('timeupdate', () => {
      if (!isActive()) return;
      events?.time(element.currentTime);
      watchEnd(deck);
    });
    element.addEventListener('durationchange', () => {
      if (isActive()) events?.duration(element.duration);
    });
    element.addEventListener('playing', () => {
      if (!isActive()) return;
      starting = false;
      events?.playing();
    });
    element.addEventListener('waiting', () => {
      if (isActive()) events?.buffering();
    });
    element.addEventListener('pause', () => {
      if (isActive() && !starting && !element.ended) events?.paused();
    });
    element.addEventListener('ended', () => {
      // A planned start that a throttled timer has not reached yet goes now.
      if (startPlanned) {
        cancelStart?.();
        startPlanned();
        return;
      }
      if (isActive()) events?.ended();
      else release(deck);
    });
    element.addEventListener('error', () => {
      if (isActive() && element.src && deck.track) events?.failed(deck.track);
    });
    return deck;
  }

  function release(deck: Deck): void {
    deck.element.pause();
    if (deck.url) {
      deck.element.removeAttribute('src');
      deck.element.load();
      if (deck.url.startsWith('blob:')) URL.revokeObjectURL(deck.url);
    }
    deck.url = null;
    deck.track = null;
  }

  /** Loads a song's bytes onto a deck without starting it. */
  async function prepare(deck: Deck, track: Track): Promise<boolean> {
    let url: string;
    try {
      // A two-hour mix plays straight from the server rather than from memory.
      url =
        (await deps.streamUrl(track.path)) ??
        URL.createObjectURL(
          new Blob([await deps.read(track.path)], { type: typeOfName(track.path).mime }),
        );
    } catch {
      return false;
    }
    if (deck.url?.startsWith('blob:')) URL.revokeObjectURL(deck.url);
    deck.url = url;
    deck.track = track;
    deck.element.src = deck.url;
    deck.element.defaultPlaybackRate = deck.element.playbackRate = rate;
    return true;
  }

  /** Looks at how much of the song is left and readies or starts what follows. */
  function watchEnd(deck: Deck): void {
    if (handedOver) return;
    const { duration, currentTime, paused } = deck.element;
    if (paused || !Number.isFinite(duration) || duration <= 0) return;
    const remaining = duration - currentTime;
    if (remaining > PREPARE_AHEAD) return;
    const fade = deps.crossfade();
    if (fade <= 0 && !deps.gapless()) return;
    const following = events?.peekNext() ?? null;
    if (!following) return;
    if (preparing?.path !== following.path) {
      const standby = other();
      preparing = { path: following.path, done: prepare(standby, following) };
    }
    // Never fade longer than the song has left or longer than half of it.
    const lead = fade > 0 ? Math.min(fade, duration / 2) : GAPLESS_LEAD;
    if (remaining <= lead) {
      handedOver = true;
      if (!events?.nearEnd()) handedOver = false;
    }
  }

  function clearFade(): void {
    cancelFade?.();
    cancelFade = null;
  }

  function play(deck: Deck): void {
    deps.wake();
    void deck.element.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      starting = false;
      events?.paused();
    });
  }

  /** Stops whichever decks are sounding. */
  function silence(): void {
    clearFade();
    cancelStart?.();
    cancelStart = null;
    startPlanned = null;
    if (!decks) return;
    for (const deck of decks) deck.element.pause();
  }

  /** The next song is on the other deck: bring it in over the old one. */
  function runTogether(lead: number, request: LoadRequest): void {
    const outgoing = current();
    const incoming = other();
    const remaining = Number.isFinite(outgoing.element.duration)
      ? outgoing.element.duration - outgoing.element.currentTime
      : 0;
    const fade = Math.min(lead, Math.max(0, remaining));
    active = 1 - active;
    handedOver = false;
    if (request.startAt) incoming.element.currentTime = request.startAt;

    if (lead > 0 && fade > 0.05) {
      incoming.fader?.set(0);
      incoming.fader?.ramp(1, fade, 'in');
      outgoing.fader?.ramp(0, fade, 'out');
      play(incoming);
      cancelFade = deps.schedule(
        () => {
          cancelFade = null;
          outgoing.fader?.set(0);
          release(outgoing);
        },
        fade * 1000 + 120,
      );
      return;
    }

    incoming.fader?.set(1);
    const begin = () => {
      cancelStart = null;
      startPlanned = null;
      release(outgoing);
      play(incoming);
    };
    if (remaining > 0.02) {
      startPlanned = begin;
      cancelStart = deps.schedule(begin, remaining * 1000);
    } else {
      begin();
    }
  }

  async function loadOntoCurrent(track: Track, request: LoadRequest, mine: number): Promise<void> {
    const deck = current();
    const ok = await prepare(deck, track);
    if (mine !== token) return;
    if (!ok) {
      starting = false;
      events?.failed(track);
      return;
    }
    deck.fader?.set(1);
    if (request.startAt) deck.element.currentTime = request.startAt;
    if (request.autoplay) {
      play(deck);
    } else {
      starting = false;
      events?.paused();
    }
  }

  return {
    connect: (next) => {
      events = next;
    },
    load: (track, request) => {
      const mine = ++token;
      starting = true;
      rate = request.rate;
      if (request.autoplay) deps.wake();
      const ready = preparing?.path === track.path ? preparing.done : null;
      preparing = null;
      const fade = deps.crossfade();
      const flowing = request.natural && !current().element.paused && (fade > 0 || deps.gapless());

      if (flowing && ready) {
        void ready.then((ok) => {
          if (mine !== token) return;
          if (ok) {
            runTogether(fade, request);
          } else {
            handedOver = false;
            starting = false;
            events?.failed(track);
          }
        });
        return;
      }

      handedOver = false;
      silence();
      release(other());
      void loadOntoCurrent(track, request, mine);
    },
    hasMedia: () => Boolean(decks && current().url),
    play: () => {
      play(current());
    },
    pause: () => {
      // A fade in progress ends now: only the song being heard can resume.
      clearFade();
      cancelStart?.();
      cancelStart = null;
      startPlanned = null;
      preparing = null;
      handedOver = false;
      starting = false;
      if (other().url) release(other());
      current().fader?.set(1);
      current().element.pause();
    },
    replay: () => {
      const deck = current();
      handedOver = false;
      deck.element.currentTime = 0;
      play(deck);
    },
    seek: (seconds) => {
      clearFade();
      preparing = null;
      handedOver = false;
      if (other().url) release(other());
      const deck = current();
      deck.fader?.set(1);
      if (deck.url) deck.element.currentTime = Math.max(0, seconds);
    },
    currentTime: () => (decks ? current().element.currentTime : 0),
    totalTime: () => {
      const duration = decks ? current().element.duration : NaN;
      return Number.isFinite(duration) ? duration : null;
    },
    setRate: (next) => {
      rate = next;
      if (!decks) return;
      for (const deck of decks) deck.element.defaultPlaybackRate = deck.element.playbackRate = next;
    },
    setVolume: (next) => {
      volume = next;
      if (!decks) return;
      const throughGraph = deps.setMaster(next);
      for (const deck of decks) deck.element.volume = throughGraph ? 1 : next;
    },
    unload: () => {
      token++;
      handedOver = false;
      starting = false;
      preparing = null;
      silence();
      if (decks) for (const deck of decks) release(deck);
    },
  };
}
