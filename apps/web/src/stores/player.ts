/**
 * The audio player: one audio element shared by Music, Podcasts, Control
 * Center and the browser's media keys (via the Media Session API).
 * Songs are read from the Linux file system into blob URLs as they play;
 * tracks with a web address stream from it instead.
 */
import { create } from 'zustand';

import { notify } from '@/stores/notifications';
import { useSettingsStore } from '@/stores/settings';
import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';
import { nextPosition, playOrder, previousPosition, type Repeat } from '@/system/media/queue';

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

/* ------------------------------------------------------------ audio */

let audio: HTMLAudioElement | null = null;
let objectUrl: string | null = null;
/** Bumped on every load so a slow read cannot start a song that was skipped. */
let loadToken = 0;
/** Songs that failed in a row, so a queue of unplayable files stops. */
let failures = 0;
/** How the app that owns the queue wants it played. */
let session: PlayOptions = {};

function outputVolume(): number {
  const { volume, muted } = useSettingsStore.getState();
  return muted ? 0 : volume * usePlayerStore.getState().volume;
}

function element(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  a.preload = 'auto';
  a.volume = outputVolume();
  a.addEventListener('timeupdate', () => usePlayerStore.setState({ time: a.currentTime }));
  a.addEventListener('durationchange', () => {
    if (Number.isFinite(a.duration)) usePlayerStore.setState({ duration: a.duration });
  });
  a.addEventListener('playing', () => {
    failures = 0;
    usePlayerStore.setState({ status: 'playing' });
  });
  a.addEventListener('pause', () => {
    if (usePlayerStore.getState().status === 'playing')
      usePlayerStore.setState({ status: 'paused' });
  });
  a.addEventListener('ended', () => {
    const track = currentTrack();
    if (track && session.onEnded) session.onEnded(track);
    else advance(true);
  });
  a.addEventListener('error', () => {
    const track = currentTrack();
    if (!track || !a.src) return;
    failed(track);
  });
  useSettingsStore.subscribe(() => (a.volume = outputVolume()));
  usePlayerStore.subscribe((s, p) => {
    if (s.volume !== p.volume) a.volume = outputVolume();
  });
  audio = a;
  return a;
}

function failed(track: Track): void {
  failures++;
  notify({
    appId: session.owner ?? 'music',
    title: `Can’t play this ${session.noun ?? 'song'}`,
    body: track.url
      ? `“${track.title}” could not be loaded. Check your connection, or try again later.`
      : `“${track.title}” could not be played. It may be damaged or in an unsupported format.`,
  });
  const { queue } = usePlayerStore.getState();
  if (failures < queue.length) advance(false);
  else stop();
}

async function load(autoplay: boolean): Promise<void> {
  const track = currentTrack();
  const a = element();
  const token = ++loadToken;
  if (!track) return;
  usePlayerStore.setState({
    status: 'loading',
    time: track.startAt ?? 0,
    duration: track.duration ?? 0,
  });
  updateMediaSession(track);
  if (track.url) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    a.src = track.url;
  } else {
    let bytes: Uint8Array<ArrayBuffer>;
    try {
      bytes = await fs.read(track.path);
    } catch {
      if (token === loadToken) failed(track);
      return;
    }
    if (token !== loadToken) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(new Blob([bytes], { type: typeOfName(track.path).mime }));
    a.src = objectUrl;
  }
  // A new source resets the speed to the default one.
  a.defaultPlaybackRate = a.playbackRate = usePlayerStore.getState().rate;
  // Before the file has loaded this sets where playback begins.
  if (track.startAt) a.currentTime = track.startAt;
  if (autoplay) {
    a.play().catch((error: unknown) => {
      // AbortError just means another song was chosen before this one started.
      if (token === loadToken && !(error instanceof DOMException && error.name === 'AbortError')) {
        usePlayerStore.setState({ status: 'paused' });
      }
    });
  } else {
    usePlayerStore.setState({ status: 'paused' });
  }
}

/** Repeat as it applies to the queue that is playing. */
const repeatMode = (): Repeat => (session.inOrder ? 'off' : usePlayerStore.getState().repeat);

function advance(ended: boolean): void {
  const { position, order } = usePlayerStore.getState();
  const repeat = repeatMode();
  const next = nextPosition(position, order.length, repeat, ended);
  if (next === null) {
    // Back to the first song, ready to play again.
    usePlayerStore.setState({ position: 0 });
    void load(false);
    return;
  }
  if (next === position && audio) {
    audio.currentTime = 0;
    void audio.play();
    return;
  }
  usePlayerStore.setState({ position: next });
  void load(true);
}

/* ----------------------------------------------------------- actions */

/** Replaces the queue with `tracks` and plays `tracks[start]`. */
export function playTracks(tracks: Track[], start = 0, options: PlayOptions = {}): void {
  const shuffle = !options.inOrder && usePlayerStore.getState().shuffle;
  failures = 0;
  session = options;
  usePlayerStore.setState({
    queue: tracks,
    order: playOrder(tracks.length, start, shuffle),
    position: shuffle ? 0 : start,
    owner: options.owner ?? 'music',
    rate: clampRate(options.rate ?? 1),
  });
  void load(true);
}

export function togglePlay(): void {
  const state = usePlayerStore.getState();
  if (!currentTrack(state)) return;
  const a = element();
  if (state.status === 'playing') a.pause();
  else if (!a.src) void load(true);
  else void a.play().catch(() => undefined);
}

export function next(): void {
  if (!currentTrack()) return;
  if (session.onNext) session.onNext();
  else advance(false);
}

export function previous(): void {
  const { position, order, time } = usePlayerStore.getState();
  if (!currentTrack()) return;
  const target = previousPosition(position, order.length, repeatMode(), time);
  if (target === 'restart') {
    seek(0);
    return;
  }
  usePlayerStore.setState({ position: target });
  void load(usePlayerStore.getState().status !== 'paused');
}

export function seek(seconds: number): void {
  if (!audio?.src) return;
  audio.currentTime = Math.max(0, seconds);
  usePlayerStore.setState({ time: audio.currentTime });
}

/** Jumps `seconds` forward (or back, when negative), staying within the track. */
export function skip(seconds: number): void {
  if (!audio?.src) return;
  const target = audio.currentTime + seconds;
  seek(Number.isFinite(audio.duration) ? Math.min(target, audio.duration) : target);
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
  if (audio) audio.defaultPlaybackRate = audio.playbackRate = clamped;
}

export function setVolume(volume: number): void {
  usePlayerStore.setState({ volume: Math.min(1, Math.max(0, volume)) });
}

export function toggleShuffle(): void {
  const state = usePlayerStore.getState();
  const shuffle = !state.shuffle;
  const index = state.order[state.position] ?? 0;
  usePlayerStore.setState({
    shuffle,
    order: playOrder(state.queue.length, index, shuffle),
    position: shuffle ? 0 : index,
  });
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
  loadToken++;
  session = {};
  if (audio) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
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
  usePlayerStore.setState({ queue: queue.map((t) => tracks.get(t.path) ?? t) });
}

/* ------------------------------------------------------ media keys */

function updateMediaSession(track: Track): void {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title || basename(track.path),
    artist: track.artist,
    album: track.album,
    artwork: track.artwork ? [{ src: track.artwork }] : [],
  });
}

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
