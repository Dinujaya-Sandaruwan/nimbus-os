/**
 * Playing episodes on the desktop's shared player: from the downloaded
 * file when there is one, otherwise streamed (through the relay when the
 * page can't load the address itself). Keeps the listener's place, moves
 * on through Up Next and runs the sleep timer.
 */
import { create } from 'zustand';

import { needsRelay, relayedUrl } from '@/system/network/remote';
import { webAccess } from '@/system/network/web-access';
import {
  currentTrack,
  playTracks,
  setRate,
  togglePlay,
  usePlayerStore,
  type Track,
} from '@/stores/player';

import { deleteDownload } from './downloads';
import {
  addToHistory,
  changeSettings,
  dequeue,
  markPlayed,
  progressOf,
  resumeAt,
  setProgress,
  useLibrary,
  type EpisodeRef,
} from './store';

export const OWNER = 'podcasts';
/** How often the place in an episode is saved while it plays (seconds). */
const SAVE_EVERY = 5;

export type SleepTimer = { kind: 'at'; endsAt: number } | { kind: 'episode' } | null;

interface PlaybackState {
  /** The episode on the player, while Podcasts owns it. */
  current: EpisodeRef | null;
  sleep: SleepTimer;
}

export const usePlayback = create<PlaybackState>()(() => ({ current: null, sleep: null }));

let savedAt = 0;
let sleepTimeout: ReturnType<typeof setTimeout> | undefined;
let watching = false;

/** The address the player loads to stream an episode. */
export async function streamUrl(url: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!needsRelay(parsed)) return url;
  return relayedUrl(await webAccess(), url) ?? url;
}

async function trackFor(ref: EpisodeRef): Promise<Track | null> {
  const { episode, show } = ref;
  const download = useLibrary.getState().downloads[ref.key];
  const common = {
    title: episode.title,
    artist: show.title,
    album: show.title,
    ...(episode.duration ? { duration: episode.duration } : {}),
    ...((episode.artwork ?? show.artwork) ? { artwork: episode.artwork ?? show.artwork } : {}),
  };
  if (download) return { ...common, path: download.path };
  if (!episode.audio) return null;
  return { ...common, path: ref.key, url: await streamUrl(episode.audio.url) };
}

function save(time: number, duration: number): void {
  const current = usePlayback.getState().current;
  if (!current) return;
  savedAt = time;
  setProgress(current.key, time, duration > 0 ? duration : undefined);
}

/** Saves the listener's place as the player moves, once. */
function watch(): void {
  if (watching) return;
  watching = true;
  usePlayerStore.subscribe((state, previous) => {
    const current = usePlayback.getState().current;
    if (!current) return;
    if (state.owner !== OWNER || state.queue.length === 0) {
      // Another app took the player over, or it was stopped.
      if (previous.status !== 'loading') save(previous.time, previous.duration);
      usePlayback.setState({ current: null });
      return;
    }
    if (state.status === 'loading') return;
    const paused = state.status !== previous.status && state.status === 'paused';
    if (paused || Math.abs(state.time - savedAt) >= SAVE_EVERY) save(state.time, state.duration);
  });
}

function onEnded(): void {
  const current = usePlayback.getState().current;
  if (!current) return;
  markPlayed([current.key]);
  const { settings, downloads } = useLibrary.getState();
  if (settings.deletePlayed && downloads[current.key]) void deleteDownload(current.key);
  if (usePlayback.getState().sleep?.kind === 'episode') {
    setSleepTimer(null);
    return;
  }
  if (settings.continuous) playNext();
}

/** Plays the first episode in Up Next, if there is one. */
export function playNext(): boolean {
  const { queue, snapshots } = useLibrary.getState();
  const ref = queue.map((key) => snapshots[key]).find((r) => r?.episode.audio);
  if (!ref) return false;
  void playEpisode(ref);
  return true;
}

/**
 * Plays an episode from where the listener left off (or from `startAt`),
 * taking it out of Up Next.
 */
export async function playEpisode(ref: EpisodeRef, startAt?: number): Promise<boolean> {
  const track = await trackFor(ref);
  if (!track) return false;
  watch();
  const current = usePlayback.getState().current;
  const player = usePlayerStore.getState();
  // Keep the place in the episode being left.
  if (current && player.owner === OWNER && player.status !== 'loading') {
    save(player.time, player.duration);
  }
  // Listening again to a finished episode starts it over as unplayed.
  if (progressOf(ref.key)?.played) markPlayed([ref.key], false);
  const from = startAt ?? resumeAt(ref.key);
  // No episode is current while the player switches, so the old one's
  // time isn't saved as the new one's place.
  usePlayback.setState({ current: null });
  playTracks([{ ...track, ...(from > 0 ? { startAt: from } : {}) }], 0, {
    owner: OWNER,
    noun: 'episode',
    rate: useLibrary.getState().settings.rate,
    inOrder: true,
    onEnded,
    onNext: playNext,
  });
  savedAt = from;
  usePlayback.setState({ current: ref });
  dequeue(ref.key);
  addToHistory(ref);
  return true;
}

/** Whether `key` is the episode on the player. */
export function isCurrent(key: string): boolean {
  return usePlayback.getState().current?.key === key && currentTrack() !== null;
}

/** Changes the playback speed now and for later episodes. */
export function setSpeed(rate: number): void {
  setRate(rate);
  changeSettings({ rate: usePlayerStore.getState().rate });
}

function pause(): void {
  if (usePlayerStore.getState().status === 'playing') togglePlay();
}

/** Pauses after `minutes`, at the end of the episode, or never (null). */
export function setSleepTimer(timer: number | 'episode' | null): void {
  clearTimeout(sleepTimeout);
  sleepTimeout = undefined;
  if (timer === null) {
    usePlayback.setState({ sleep: null });
  } else if (timer === 'episode') {
    usePlayback.setState({ sleep: { kind: 'episode' } });
  } else {
    const ms = timer * 60_000;
    usePlayback.setState({ sleep: { kind: 'at', endsAt: Date.now() + ms } });
    sleepTimeout = setTimeout(() => {
      pause();
      usePlayback.setState({ sleep: null });
    }, ms);
  }
}

/** Forgets the episode playing and the sleep timer (for tests). */
export function resetPlayback(): void {
  clearTimeout(sleepTimeout);
  usePlayback.setState({ current: null, sleep: null });
  savedAt = 0;
}
