/**
 * The audio player: one queue shared by Music, Podcasts, Control Center and
 * the browser's media keys (via the Media Session API). The sound itself
 * comes from an engine, a plain audio element unless the app brings its own.
 */
import { create } from 'zustand';

import { notify } from '@/stores/notifications';
import { useSettingsStore } from '@/stores/settings';
import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';
import {
  nextPass,
  nextPosition,
  playOrder,
  previousPosition,
  reorderForShuffle,
  type Repeat,
} from '@/system/media/queue';

export type { Repeat };

export interface Track {
  path: string;
  title: string;
  artist: string;
  album: string;
  albumArtist?: string;
  track?: number;
  year?: number;
  genre?: string;
  /** Seconds, if known before playing. */
  duration?: number;
  /** Object URL of the cover art. */
  artwork?: string;
  /** Stream from this web address instead of reading `path`. */
  url?: string;
  /** Seconds to start from, to pick up where the listener left off. */
  startAt?: number;
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused';

/** How an app wants its tracks played. */
export interface PlayOptions {
  /** The app playing, whose name goes on errors; `stop(owner)` only stops its own. */
  owner?: string;
  /** What a track is called in messages ("song", "episode"). */
  noun?: string;
  /** Playback speed; songs play at 1×. */
  rate?: number;
  /** Plays the queue in order, ignoring shuffle and repeat. */
  inOrder?: boolean;
  /** Called when a track finishes, instead of moving on through the queue. */
  onEnded?: (track: Track) => void;
  /** Called for "next track", instead of moving on through the queue. */
  onNext?: () => void;
  /** What makes the sound; a plain audio element when left out. */
  engine?: PlayerEngine;
}

interface PlayerState {
  queue: Track[];
  /** Indices into `queue`, in play order. */
  order: number[];
  /** Position within `order`. */
  position: number;
  status: PlayerStatus;
  time: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: Repeat;
  /** The app whose tracks are loaded. */
  owner: string;
  rate: number;
}

const PREFS_KEY = 'nimbus.player';

function loadPrefs(): Pick<PlayerState, 'volume' | 'shuffle' | 'repeat'> {
  const defaults = { volume: 1, shuffle: false, repeat: 'off' as Repeat };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<PlayerState>;
    return {
      volume:
        typeof saved.volume === 'number' ? Math.min(1, Math.max(0, saved.volume)) : defaults.volume,
      shuffle: saved.shuffle === true,
      repeat: saved.repeat === 'all' || saved.repeat === 'one' ? saved.repeat : 'off',
    };
  } catch {
    return defaults;
  }
}

export const usePlayerStore = create<PlayerState>()(() => ({
  queue: [],
  order: [],
  position: 0,
  status: 'idle',
  time: 0,
  duration: 0,
  owner: 'music',
  rate: 1,
  ...loadPrefs(),
}));

usePlayerStore.subscribe((state, previous) => {
  if (
    state.volume === previous.volume &&
    state.shuffle === previous.shuffle &&
    state.repeat === previous.repeat
  ) {
    return;
  }
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ volume: state.volume, shuffle: state.shuffle, repeat: state.repeat }),
    );
  } catch {
    // Private windows may refuse storage; preferences just won't stick.
  }
});

export function currentTrack(state: PlayerState = usePlayerStore.getState()): Track | null {
  return state.queue[state.order[state.position] ?? -1] ?? null;
}

/* ---------------------------------------------------------- engines */

/** How an engine tells the player what the sound is doing. */
export interface EngineEvents {
  time: (seconds: number) => void;
  duration: (seconds: number) => void;
  /** Sound is coming out. */
  playing: () => void;
  paused: () => void;
  /** Waiting for data, with the intention of playing. */
  buffering: () => void;
  ended: () => void;
  failed: (track: Track, options?: { quiet?: boolean }) => void;
  /** The song that plays next by itself, for engines that prepare it early. */
  peekNext: () => Track | null;
  /**
   * The engine wants to run into the next song now, before this one ends.
   * Moves the queue on and loads it, or returns false when no song follows.
   */
  nearEnd: () => boolean;
}

/** What to start, for `PlayerEngine.load`. */
export interface LoadRequest {
  autoplay: boolean;
  /** Seconds to begin from. */
  startAt?: number | undefined;
  rate: number;
  /** The song before it finished by itself, so the two may run together. */
  natural: boolean;
}

/** Makes the sound for a queue. The default is one plain audio element. */
export interface PlayerEngine {
  /** Called when the engine takes over, and given how to report back. */
  connect: (events: EngineEvents) => void;
  load: (track: Track, request: LoadRequest) => void;
  /** Whether a track is loaded and `play` can resume it. */
  hasMedia: () => boolean;
  play: () => void;
  pause: () => void;
  /** Back to the start of the loaded track, playing. */
  replay: () => void;
  seek: (seconds: number) => void;
  /** Where playback is, in seconds. */
  currentTime: () => number;
  /** The loaded track's length, if known. */
  totalTime: () => number | null;
  setRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  /** Stops and lets go of the loaded track. */
  unload: () => void;
}

/** Songs that failed in a row, so a queue of unplayable files stops. */
let failures = 0;
/** How the app that owns the queue wants it played. */
let session: PlayOptions = {};
/** One-shot starting point for the next load, from `restoreQueue`. */
let resumeAt: number | null = null;

function outputVolume(): number {
  const { volume, muted } = useSettingsStore.getState();
  return muted ? 0 : volume * usePlayerStore.getState().volume;
}

const events: EngineEvents = {
  time: (seconds) => {
    usePlayerStore.setState({ time: seconds });
    updatePositionState();
  },
  duration: (seconds) => {
    if (Number.isFinite(seconds)) usePlayerStore.setState({ duration: seconds });
  },
  playing: () => {
    failures = 0;
    usePlayerStore.setState({ status: 'playing' });
  },
  paused: () => {
    const { status } = usePlayerStore.getState();
    if (status === 'playing' || status === 'loading') usePlayerStore.setState({ status: 'paused' });
  },
  buffering: () => usePlayerStore.setState({ status: 'loading' }),
  ended: () => {
    const track = currentTrack();
    if (track && session.onEnded) session.onEnded(track);
    else advance(true);
  },
  failed,
  peekNext: () => {
    const position = followingPosition();
    if (position === null) return null;
    const { queue, order, shuffle } = usePlayerStore.getState();
    // A shuffled queue picks its next pass only when it gets there.
    if (shuffle && position === 0) return null;
    return queue[order[position] ?? -1] ?? null;
  },
  nearEnd: () => {
    if (followingPosition() === null) return false;
    advance(true);
    return true;
  },
};

/**
 * The plain engine: one audio element. Songs are read from the Linux file
 * system into blob URLs as they play; tracks with a web address stream from
 * it instead.
 */
function createAudioElementEngine(): PlayerEngine {
  let audio: HTMLAudioElement | null = null;
  let objectUrl: string | null = null;
  /** Bumped on every load so a slow read cannot start a song that was skipped. */
  let loadToken = 0;
  /** The listener wants sound. Cleared by a pause pressed while a file is still being read. */
  let wanted = false;
  let report: EngineEvents | null = null;

  const element = (): HTMLAudioElement => {
    if (audio) return audio;
    const a = new Audio();
    a.preload = 'auto';
    a.volume = outputVolume();
    a.addEventListener('timeupdate', () => report?.time(a.currentTime));
    a.addEventListener('durationchange', () => report?.duration(a.duration));
    a.addEventListener('playing', () => report?.playing());
    a.addEventListener('pause', () => {
      // Loading a new song pauses the old one, which is not the listener pausing.
      if (usePlayerStore.getState().status === 'playing') report?.paused();
    });
    a.addEventListener('ended', () => report?.ended());
    a.addEventListener('error', () => {
      const track = currentTrack();
      if (!track || !a.src) return;
      report?.failed(track);
    });
    audio = a;
    return a;
  };

  const releaseUrl = () => {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
  };

  const start = async (track: Track, request: LoadRequest) => {
    const a = element();
    const token = ++loadToken;
    wanted = request.autoplay;
    if (track.url) {
      releaseUrl();
      a.src = track.url;
    } else {
      let bytes: Uint8Array<ArrayBuffer>;
      try {
        bytes = await fs.read(track.path);
      } catch {
        if (token === loadToken) report?.failed(track);
        return;
      }
      if (token !== loadToken) return;
      releaseUrl();
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: typeOfName(track.path).mime }));
      a.src = objectUrl;
    }
    // A new source resets the speed to the default one.
    a.defaultPlaybackRate = a.playbackRate = request.rate;
    // Before the file has loaded this sets where playback begins.
    if (request.startAt) a.currentTime = request.startAt;
    if (wanted) {
      a.play().catch((error: unknown) => {
        // AbortError just means another song was chosen before this one started.
        if (
          token === loadToken &&
          !(error instanceof DOMException && error.name === 'AbortError')
        ) {
          usePlayerStore.setState({ status: 'paused' });
        }
      });
    } else {
      usePlayerStore.setState({ status: 'paused' });
    }
  };

  return {
    connect: (next) => {
      report = next;
    },
    load: (track, request) => void start(track, request),
    hasMedia: () => Boolean(audio?.src),
    play: () => {
      wanted = true;
      void element()
        .play()
        .catch(() => undefined);
    },
    pause: () => {
      wanted = false;
      audio?.pause();
    },
    replay: () => {
      if (!audio) return;
      audio.currentTime = 0;
      void audio.play();
    },
    seek: (seconds) => {
      if (audio?.src) audio.currentTime = Math.max(0, seconds);
    },
    currentTime: () => audio?.currentTime ?? 0,
    totalTime: () => (audio && Number.isFinite(audio.duration) ? audio.duration : null),
    setRate: (rate) => {
      if (audio) audio.defaultPlaybackRate = audio.playbackRate = rate;
    },
    setVolume: (volume) => {
      if (audio) audio.volume = volume;
    },
    unload: () => {
      loadToken++;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      releaseUrl();
    },
  };
}

const defaultEngine = createAudioElementEngine();
let engine: PlayerEngine = defaultEngine;
defaultEngine.connect(events);

/** Hands the sound over to `next`, silencing whatever was playing. */
function switchEngine(next: PlayerEngine): void {
  if (next === engine) return;
  engine.unload();
  engine = next;
  engine.connect(events);
  engine.setVolume(outputVolume());
}

useSettingsStore.subscribe(() => engine.setVolume(outputVolume()));
usePlayerStore.subscribe((s, p) => {
  if (s.volume !== p.volume) engine.setVolume(outputVolume());
});

function failed(track: Track, options: { quiet?: boolean } = {}): void {
  failures++;
  if (!options.quiet) {
    notify({
      appId: session.owner ?? 'music',
      title: `Can’t play this ${session.noun ?? 'song'}`,
      body: track.url
        ? `“${track.title}” could not be loaded. Check your connection, or try again later.`
        : `“${track.title}” could not be played. It may be damaged or in an unsupported format.`,
    });
  }
  const { queue } = usePlayerStore.getState();
  if (failures < queue.length) advance(false);
  else stop();
}

function load(autoplay: boolean, natural = false): void {
  const track = currentTrack();
  if (!track) return;
  const startAt = resumeAt ?? track.startAt;
  resumeAt = null;
  usePlayerStore.setState({
    status: 'loading',
    time: startAt ?? 0,
    duration: track.duration ?? 0,
  });
  updateMediaSession(track);
  engine.load(track, {
    autoplay,
    startAt,
    rate: usePlayerStore.getState().rate,
    natural,
  });
}

/** Repeat as it applies to the queue that is playing. */
const repeatMode = (): Repeat => (session.inOrder ? 'off' : usePlayerStore.getState().repeat);

/** Where the queue goes when this song finishes, if it moves on at all. */
function followingPosition(): number | null {
  const { position, order } = usePlayerStore.getState();
  if (session.onEnded) return null;
  const following = nextPosition(position, order.length, repeatMode(), true);
  return following === position ? null : following;
}

function advance(ended: boolean): void {
  const { position, order, shuffle } = usePlayerStore.getState();
  const repeat = repeatMode();
  const next = nextPosition(position, order.length, repeat, ended);
  if (next === null) {
    // Back to the first song, ready to play again.
    usePlayerStore.setState({ position: 0 });
    load(false);
    return;
  }
  if (next === position) {
    engine.replay();
    return;
  }
  if (next === 0 && position > 0 && shuffle && !session.inOrder) {
    // Round again in a new order, keeping the last round to go back through.
    usePlayerStore.setState({ order: [...order, ...nextPass(order)], position: order.length });
  } else {
    usePlayerStore.setState({ position: next });
  }
  load(true, ended);
}

/* ----------------------------------------------------------- actions */

/** Replaces the queue with `tracks` and plays `tracks[start]`. */
export function playTracks(tracks: Track[], start = 0, options: PlayOptions = {}): void {
  const shuffle = !options.inOrder && usePlayerStore.getState().shuffle;
  failures = 0;
  session = options;
  resumeAt = null;
  switchEngine(options.engine ?? defaultEngine);
  usePlayerStore.setState({
    queue: tracks,
    order: playOrder(tracks.length, start, shuffle),
    position: shuffle ? 0 : start,
    owner: options.owner ?? 'music',
    rate: clampRate(options.rate ?? 1),
  });
  load(true);
}

export function togglePlay(): void {
  const state = usePlayerStore.getState();
  if (!currentTrack(state)) return;
  if (state.status === 'playing') engine.pause();
  else if (state.status === 'loading') {
    // The button reads Pause while a song loads, and the song may never report starting.
    engine.pause();
    usePlayerStore.setState({ status: 'paused' });
  } else if (!engine.hasMedia()) load(true);
  else engine.play();
}

export function next(): void {
  if (!currentTrack()) return;
  if (session.onNext) session.onNext();
  else advance(false);
}

export function previous(): void {
  const { position, order, time, shuffle } = usePlayerStore.getState();
  if (!currentTrack()) return;
  // Shuffled history has a real beginning; wrapping would jump into the future.
  const repeat = shuffle ? 'off' : repeatMode();
  const target = previousPosition(position, order.length, repeat, time);
  if (target === 'restart') {
    seek(0);
    return;
  }
  usePlayerStore.setState({ position: target });
  load(usePlayerStore.getState().status !== 'paused');
}

export function seek(seconds: number): void {
  if (!engine.hasMedia()) {
    // A restored queue has nothing loaded yet; start from here when it plays.
    if (currentTrack() && resumeAt !== null) {
      resumeAt = Math.max(0, seconds);
      usePlayerStore.setState({ time: resumeAt });
    }
    return;
  }
  engine.seek(seconds);
  usePlayerStore.setState({ time: engine.currentTime() });
}

/** Jumps `seconds` forward (or back, when negative), staying within the track. */
export function skip(seconds: number): void {
  if (!engine.hasMedia()) return;
  const target = engine.currentTime() + seconds;
  const total = engine.totalTime();
  seek(total === null ? target : Math.min(target, total));
}

export const MIN_RATE = 0.5;
export const MAX_RATE = 3;

function clampRate(rate: number): number {
  return Number.isFinite(rate) ? Math.min(MAX_RATE, Math.max(MIN_RATE, rate)) : 1;
}

/** Sets the playback speed; the pitch stays the same. */
export function setRate(rate: number): void {
  const clamped = clampRate(rate);
  usePlayerStore.setState({ rate: clamped });
  engine.setRate(clamped);
}

export function setVolume(volume: number): void {
  usePlayerStore.setState({ volume: Math.min(1, Math.max(0, volume)) });
}

export function toggleShuffle(): void {
  const state = usePlayerStore.getState();
  const shuffle = !state.shuffle;
  usePlayerStore.setState({ shuffle, ...reorderForShuffle(state.order, state.position, shuffle) });
}

export function setRepeat(repeat: Repeat): void {
  usePlayerStore.setState({ repeat });
}

/** Off → all → one → off, like the repeat button. */
export function cycleRepeat(): void {
  const { repeat } = usePlayerStore.getState();
  setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off');
}

/**
 * Stops playback and forgets the queue. With an `owner` (an app quitting),
 * only stops when that app's tracks are the ones loaded.
 */
export function stop(owner?: string): void {
  if (owner !== undefined && owner !== usePlayerStore.getState().owner) return;
  session = {};
  resumeAt = null;
  engine.unload();
  switchEngine(defaultEngine);
  usePlayerStore.setState({
    queue: [],
    order: [],
    position: 0,
    status: 'idle',
    time: 0,
    duration: 0,
  });
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}

/** Keeps songs in the queue up to date when the library re-reads them. */
export function updateTracks(tracks: Map<string, Track>): void {
  const { queue } = usePlayerStore.getState();
  if (!queue.some((t) => tracks.has(t.path) && tracks.get(t.path) !== t)) return;
  const before = currentTrack();
  usePlayerStore.setState({ queue: queue.map((t) => tracks.get(t.path) ?? t) });
  const after = currentTrack();
  // A picture found later should reach the operating system's controls too.
  if (after && after !== before) updateMediaSession(after);
}

/* ------------------------------------------------------- the queue */

/** Adds `tracks` to the queue and returns the indices they got. */
function appended(tracks: Track[]): number[] {
  const { queue } = usePlayerStore.getState();
  usePlayerStore.setState({ queue: [...queue, ...tracks] });
  return tracks.map((_, i) => queue.length + i);
}

/** Plays `tracks` straight after the current song. A song already waiting moves up, rather than coming round twice. */
export function playNext(tracks: Track[]): void {
  const paths = new Set(tracks.map((track) => track.path));
  const indices = appended(tracks);
  const { queue, order, position } = usePlayerStore.getState();
  const waiting = order.slice(position + 1).filter((i) => !paths.has(queue[i]?.path ?? ''));
  usePlayerStore.setState({
    order: [...order.slice(0, position + 1), ...indices, ...waiting],
  });
}

/** Plays `tracks` after everything already waiting. */
export function addToQueue(tracks: Track[]): void {
  const indices = appended(tracks);
  usePlayerStore.setState((s) => ({ order: [...s.order, ...indices] }));
}

/** Takes an entry out of the order. `position` is an index into `order`. */
export function removeFromOrder(position: number): void {
  const state = usePlayerStore.getState();
  if (position === state.position || state.order[position] === undefined) return;
  usePlayerStore.setState({
    order: state.order.filter((_, i) => i !== position),
    position: position < state.position ? state.position - 1 : state.position,
  });
}

/** Moves a waiting song to another waiting slot. Both are indices into `order`. */
export function moveUpcoming(from: number, to: number): void {
  const { order, position } = usePlayerStore.getState();
  if (from <= position || to <= position || from >= order.length || to >= order.length) return;
  const moved = [...order];
  const [entry] = moved.splice(from, 1);
  if (entry === undefined) return;
  moved.splice(to, 0, entry);
  usePlayerStore.setState({ order: moved });
}

/** Plays the song at `position` in the order, skipping there straight away. */
export function jumpTo(position: number): void {
  const { order } = usePlayerStore.getState();
  if (position < 0 || position >= order.length) return;
  failures = 0;
  resumeAt = null;
  usePlayerStore.setState({ position });
  load(true);
}

/**
 * Forgets everything waiting after the current song. Returns how to put it back, which says false
 * when that queue has since been replaced.
 */
export function clearUpcoming(): () => boolean {
  const { queue, order, position } = usePlayerStore.getState();
  const cleared = order.slice(position + 1);
  usePlayerStore.setState({ order: order.slice(0, position + 1) });
  return () => {
    const now = usePlayerStore.getState();
    // Songs added since go on the end of the queue, so these indices still hold if the rest match.
    if (queue.some((track, i) => now.queue[i] !== track)) return false;
    const keep = now.position + 1;
    usePlayerStore.setState({
      order: [...now.order.slice(0, keep), ...cleared, ...now.order.slice(keep)],
    });
    return true;
  };
}

/** A queue saved earlier, ready to pick up where it was left. */
export interface RestoredQueue {
  tracks: Track[];
  order: number[];
  position: number;
  time: number;
}

/**
 * Puts a saved queue back, paused and with nothing loaded yet. Pressing play
 * starts it from `time`.
 */
export function restoreQueue(saved: RestoredQueue, options: PlayOptions = {}): void {
  failures = 0;
  session = options;
  switchEngine(options.engine ?? defaultEngine);
  engine.unload();
  resumeAt = saved.time;
  const track = saved.tracks[saved.order[saved.position] ?? -1];
  usePlayerStore.setState({
    queue: saved.tracks,
    order: saved.order,
    position: saved.position,
    owner: options.owner ?? 'music',
    rate: 1,
    status: 'paused',
    time: saved.time,
    duration: track?.duration ?? 0,
  });
  if (track) updateMediaSession(track);
}

/* ------------------------------------------------------ media keys */

/** Keeps the operating system's media controls showing the right position. */
function updatePositionState(): void {
  if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
  const { time, duration, rate } = usePlayerStore.getState();
  if (!Number.isFinite(duration) || duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: rate,
      position: Math.min(time, duration),
    });
  } catch {
    // Some browsers refuse odd positions while a track is changing.
  }
}

function updateMediaSession(track: Track): void {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title || basename(track.path),
    artist: track.artist,
    album: track.album,
    artwork: track.artwork ? [{ src: track.artwork }] : [],
  });
}

// Without this the operating system guesses, and a song streaming in an embedded player reads as stopped.
const SESSION_STATES: Record<PlayerStatus, MediaSessionPlaybackState> = {
  idle: 'none',
  loading: 'playing',
  playing: 'playing',
  paused: 'paused',
};
usePlayerStore.subscribe((state, previous) => {
  if (state.status === previous.status || !('mediaSession' in navigator)) return;
  navigator.mediaSession.playbackState = SESSION_STATES[state.status];
});

if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', () => togglePlay()],
    ['pause', () => togglePlay()],
    ['previoustrack', () => previous()],
    ['nexttrack', () => next()],
    ['seekto', (details) => seek(details.seekTime ?? 0)],
    ['seekbackward', (details) => skip(-(details.seekOffset ?? 10))],
    ['seekforward', (details) => skip(details.seekOffset ?? 30)],
  ];
  for (const [action, handler] of handlers) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Not every browser supports every action.
    }
  }
}
