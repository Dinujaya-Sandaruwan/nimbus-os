/**
 * The listener's podcast library, kept in IndexedDB: shows they follow,
 * how far into each episode they got, Up Next, history, saved episodes,
 * downloads and settings. Episodes in any list are kept as snapshots so
 * the lists show without fetching every feed again.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import type { Episode, Feed } from '../feeds/types';

/** Enough about a show to list it. */
export interface ShowInfo {
  feedUrl: string;
  title: string;
  author: string;
  artwork?: string;
}

export interface Subscription extends ShowInfo {
  added: number;
  /** When the feed was last read. */
  checked: number;
  /** Publish time of the newest episode known at the last check. */
  newest: number;
  /** Publish time of the newest episode the listener has been shown. */
  seen: number;
  /** Episodes out since the listener last opened the show. */
  unseen: number;
  /** Tell the listener about new episodes. */
  notify: boolean;
  /** Download new episodes as they come out. */
  autoDownload: boolean;
}

export interface Progress {
  /** Seconds in. */
  position: number;
  duration?: number;
  played: boolean;
  /** When it was last listened to or marked (ms). */
  updated: number;
}

/** An episode in one of the library's lists, with its show. */
export interface EpisodeRef {
  key: string;
  show: ShowInfo;
  episode: Episode;
}

export interface DownloadRecord {
  path: string;
  size: number;
  added: number;
}

export interface Settings {
  /** Playback speed for every show. */
  rate: number;
  skipBack: number;
  skipForward: number;
  /** Apple directory region for search and charts. */
  country: string | null;
  /** Folder in the home folder that downloads go into. */
  downloadFolder: string;
  /** Play the next episode in Up Next when one finishes. */
  continuous: boolean;
  /** Delete downloads once they have been played. */
  deletePlayed: boolean;
  /** Check followed shows for new episodes this often (minutes; 0 = never). */
  refreshMinutes: number;
}

export const DEFAULT_SETTINGS: Settings = {
  rate: 1,
  skipBack: 10,
  skipForward: 30,
  country: null,
  downloadFolder: 'Podcasts',
  continuous: true,
  deletePlayed: false,
  refreshMinutes: 60,
};

export interface LibraryState {
  subscriptions: Record<string, Subscription>;
  progress: Record<string, Progress>;
  /** Up Next, as episode keys. */
  queue: string[];
  /** Recently played, most recent first. */
  history: string[];
  saved: string[];
  downloads: Record<string, DownloadRecord>;
  snapshots: Record<string, EpisodeRef>;
  settings: Settings;
}

export const HISTORY_LIMIT = 200;
/** An episode counts as played once this close to its end (seconds). */
export const PLAYED_MARGIN = 30;

/** The library's id for an episode: its feed and the feed's id for it. */
export function episodeKey(feedUrl: string, episodeId: string): string {
  return `${feedUrl}#${episodeId}`;
}

export function refOf(feed: Pick<Feed, 'url' | 'title' | 'author' | 'artwork'>, episode: Episode) {
  return {
    key: episodeKey(feed.url, episode.id),
    show: showInfo(feed),
    episode,
  } satisfies EpisodeRef;
}

export function showInfo(feed: Pick<Feed, 'url' | 'title' | 'author' | 'artwork'>): ShowInfo {
  return {
    feedUrl: feed.url,
    title: feed.title,
    author: feed.author,
    ...(feed.artwork ? { artwork: feed.artwork } : {}),
  };
}

const EMPTY: LibraryState = {
  subscriptions: {},
  progress: {},
  queue: [],
  history: [],
  saved: [],
  downloads: {},
  snapshots: {},
  settings: DEFAULT_SETTINGS,
};

export const useLibrary = create<LibraryState>()(
  persist(() => EMPTY, {
    name: 'nimbus.podcasts',
    version: 1,
    storage: createJSONStorage(() => idbStorage),
    merge: (saved, current) => {
      const state = { ...current, ...(saved as Partial<LibraryState>) };
      return { ...state, settings: { ...DEFAULT_SETTINGS, ...state.settings } };
    },
  }),
);

/** Resolves once the saved library has been read. */
export function libraryReady(): Promise<void> {
  if (useLibrary.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const off = useLibrary.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

/* ------------------------------------------------------------ helpers */

/** Drops snapshots that no list refers to any more. */
function pruned(state: LibraryState, snapshots = state.snapshots): Record<string, EpisodeRef> {
  const used = new Set([
    ...state.queue,
    ...state.history,
    ...state.saved,
    ...Object.keys(state.downloads),
  ]);
  const kept: Record<string, EpisodeRef> = {};
  for (const [key, ref] of Object.entries(snapshots)) if (used.has(key)) kept[key] = ref;
  return kept;
}

function withSnapshot(state: LibraryState, ref: EpisodeRef): Record<string, EpisodeRef> {
  return { ...state.snapshots, [ref.key]: ref };
}

/** Applies a change to the lists, then forgets snapshots nothing uses. */
function update(change: (state: LibraryState) => Partial<LibraryState>): void {
  useLibrary.setState((state) => {
    const next = { ...state, ...change(state) };
    return { ...next, snapshots: pruned(next) };
  });
}

/* ------------------------------------------------------ subscriptions */

export function isSubscribed(feedUrl: string, state = useLibrary.getState()): boolean {
  return feedUrl in state.subscriptions;
}

export function subscribe(feed: Feed): void {
  if (isSubscribed(feed.url)) return;
  const now = Date.now();
  useLibrary.setState((state) => ({
    subscriptions: {
      ...state.subscriptions,
      [feed.url]: {
        ...showInfo(feed),
        added: now,
        checked: now,
        newest: feed.episodes[0]?.published ?? 0,
        seen: feed.episodes[0]?.published ?? 0,
        unseen: 0,
        notify: true,
        autoDownload: false,
      },
    },
  }));
}

export function unsubscribe(feedUrl: string): void {
  useLibrary.setState((state) => {
    const { [feedUrl]: _gone, ...rest } = state.subscriptions;
    return { subscriptions: rest };
  });
}

export function updateSubscription(feedUrl: string, change: Partial<Subscription>): void {
  useLibrary.setState((state) => {
    const current = state.subscriptions[feedUrl];
    if (!current) return state;
    return { subscriptions: { ...state.subscriptions, [feedUrl]: { ...current, ...change } } };
  });
}

/** The listener has looked at the show's latest episodes. */
export function markSeen(feed: Feed): void {
  const current = useLibrary.getState().subscriptions[feed.url];
  if (!current) return;
  updateSubscription(feed.url, {
    ...showInfo(feed),
    seen: Math.max(current.seen, feed.episodes[0]?.published ?? 0),
    unseen: 0,
  });
}

/**
 * Follows a publisher's move to a new feed address, carrying the
 * subscription and everything keyed by the old address along.
 */
export function moveFeed(from: string, to: string): void {
  if (from === to) return;
  const move = (key: string) =>
    key.startsWith(`${from}#`) ? `${to}${key.slice(from.length)}` : key;
  const moveRecord = <T>(record: Record<string, T>, fix?: (value: T) => T) =>
    Object.fromEntries(
      Object.entries(record).map(([key, value]) => [move(key), fix ? fix(value) : value]),
    );
  useLibrary.setState((state) => {
    const { [from]: subscription, ...others } = state.subscriptions;
    return {
      subscriptions: subscription
        ? { ...others, [to]: { ...subscription, feedUrl: to } }
        : state.subscriptions,
      progress: moveRecord(state.progress),
      queue: state.queue.map(move),
      history: state.history.map(move),
      saved: state.saved.map(move),
      downloads: moveRecord(state.downloads),
      snapshots: moveRecord(state.snapshots, (ref) =>
        ref.show.feedUrl === from
          ? { ...ref, key: move(ref.key), show: { ...ref.show, feedUrl: to } }
          : ref,
      ),
    };
  });
}

/* ------------------------------------------------------------ progress */

export function progressOf(key: string, state = useLibrary.getState()): Progress | undefined {
  return state.progress[key];
}

/** Where to pick an episode up from: its saved place unless it was finished. */
export function resumeAt(key: string, state = useLibrary.getState()): number {
  const progress = state.progress[key];
  return progress && !progress.played ? progress.position : 0;
}

export function setProgress(key: string, position: number, duration?: number): void {
  useLibrary.setState((state) => {
    const known = duration ?? state.progress[key]?.duration;
    const finished = known !== undefined && known > 0 && position >= known - PLAYED_MARGIN;
    return {
      progress: {
        ...state.progress,
        [key]: {
          position: finished ? 0 : Math.max(0, position),
          played: finished || (state.progress[key]?.played ?? false),
          updated: Date.now(),
          ...(known ? { duration: known } : {}),
        },
      },
    };
  });
}

export function markPlayed(keys: string[], played = true): void {
  if (!keys.length) return;
  useLibrary.setState((state) => {
    const progress = { ...state.progress };
    const now = Date.now();
    for (const key of keys) {
      const duration = progress[key]?.duration;
      progress[key] = { position: 0, played, updated: now, ...(duration ? { duration } : {}) };
    }
    return { progress };
  });
}

/* ------------------------------------------------------------- Up Next */

export function enqueue(ref: EpisodeRef, where: 'next' | 'last' = 'last', current?: string): void {
  update((state) => {
    const rest = state.queue.filter((k) => k !== ref.key);
    const at = where === 'last' ? rest.length : current ? rest.indexOf(current) + 1 : 0;
    return {
      queue: [...rest.slice(0, at), ref.key, ...rest.slice(at)],
      snapshots: withSnapshot(state, ref),
    };
  });
}

export function dequeue(key: string): void {
  update((state) => ({ queue: state.queue.filter((k) => k !== key) }));
}

export function moveInQueue(key: string, to: number): void {
  update((state) => {
    const rest = state.queue.filter((k) => k !== key);
    if (rest.length === state.queue.length) return {};
    const at = Math.max(0, Math.min(rest.length, to));
    return { queue: [...rest.slice(0, at), key, ...rest.slice(at)] };
  });
}

export function clearQueue(): void {
  update(() => ({ queue: [] }));
}

/* -------------------------------------------------- history and saved */

export function addToHistory(ref: EpisodeRef): void {
  update((state) => ({
    history: [ref.key, ...state.history.filter((k) => k !== ref.key)].slice(0, HISTORY_LIMIT),
    snapshots: withSnapshot(state, ref),
  }));
}

export function removeFromHistory(key: string): void {
  update((state) => ({ history: state.history.filter((k) => k !== key) }));
}

export function clearHistory(): void {
  update(() => ({ history: [] }));
}

export function isSaved(key: string, state = useLibrary.getState()): boolean {
  return state.saved.includes(key);
}

export function toggleSaved(ref: EpisodeRef): void {
  update((state) =>
    state.saved.includes(ref.key)
      ? { saved: state.saved.filter((k) => k !== ref.key) }
      : { saved: [ref.key, ...state.saved], snapshots: withSnapshot(state, ref) },
  );
}

/* ----------------------------------------------------------- downloads */

export function setDownload(ref: EpisodeRef, record: DownloadRecord): void {
  update((state) => ({
    downloads: { ...state.downloads, [ref.key]: record },
    snapshots: withSnapshot(state, ref),
  }));
}

export function forgetDownload(key: string): void {
  update((state) => {
    const { [key]: _gone, ...rest } = state.downloads;
    return { downloads: rest };
  });
}

/* ------------------------------------------------------------ settings */

export function changeSettings(change: Partial<Settings>): void {
  useLibrary.setState((state) => ({ settings: { ...state.settings, ...change } }));
}

/** Refreshes the snapshots of a show's episodes after its feed is read again. */
export function refreshSnapshots(feed: Feed): void {
  const state = useLibrary.getState();
  const byKey = new Map(feed.episodes.map((e) => [episodeKey(feed.url, e.id), e]));
  let changed = false;
  const snapshots = { ...state.snapshots };
  for (const [key, ref] of Object.entries(snapshots)) {
    const episode = byKey.get(key);
    if (episode && episode !== ref.episode) {
      snapshots[key] = { key, show: showInfo(feed), episode };
      changed = true;
    }
  }
  if (changed) useLibrary.setState({ snapshots });
}

/** Clears the library (for tests). */
export function resetLibrary(): void {
  useLibrary.setState(EMPTY);
}
