/**
 * What Music remembers between sessions: favourites, playlists, what was
 * played lately and how the sound is set up. The queue itself is saved apart
 * because it changes far more often.
 */
import { create } from 'zustand';

import type { SortKey } from './model';
import type { Source } from './types';

const KEY = 'pepol.music';
const QUEUE_KEY = 'pepol.music.queue';
const MAX_RECENTS = 200;
export const MAX_CROSSFADE = 12;

export interface Playlist {
  id: string;
  name: string;
  paths: string[];
  createdAt: number;
}

export interface EqSettings {
  enabled: boolean;
  /** Name of the preset the bands came from, or null once changed by hand. */
  preset: string | null;
  /** Decibels for each of the ten bands. */
  bands: number[];
  preamp: number;
}

export const EQ_BANDS = 10;

export interface RecentPlay {
  path: string;
  at: number;
}

interface MusicMemory {
  /** Path to when it was favourited. */
  favourites: Record<string, number>;
  playlists: Playlist[];
  /** Newest first, one entry per song. */
  recents: RecentPlay[];
  /** Seconds the songs overlap; 0 turns crossfading off. */
  crossfade: number;
  gapless: boolean;
  eq: EqSettings;
  /** Unset means the source's default: on for Driving Music. */
  shuffleBySource: Partial<Record<Source, boolean>>;
  layout: 'grid' | 'list';
  sort: { key: SortKey; descending: boolean };
  /** Videos YouTube refused to play here, by video id. */
  unplayable: Record<string, { code: number; at: number }>;
}

const flatEq = (): EqSettings => ({
  enabled: false,
  preset: 'Flat',
  bands: Array.from({ length: EQ_BANDS }, () => 0),
  preamp: 0,
});

const defaults = (): MusicMemory => ({
  favourites: {},
  playlists: [],
  recents: [],
  crossfade: 0,
  gapless: true,
  eq: flatEq(),
  shuffleBySource: {},
  layout: 'grid',
  sort: { key: 'title', descending: false },
  unplayable: {},
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Saved settings that look wrong fall back to the defaults, field by field. */
export function parseMemory(raw: string | null): MusicMemory {
  const base = defaults();
  if (!raw) return base;
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return base;
  }
  if (!isRecord(saved)) return base;
  const eq = isRecord(saved.eq) ? saved.eq : {};
  const bands = Array.isArray(eq.bands) ? eq.bands.filter((b) => typeof b === 'number') : [];
  return {
    favourites: isRecord(saved.favourites)
      ? (saved.favourites as Record<string, number>)
      : base.favourites,
    playlists: Array.isArray(saved.playlists)
      ? (saved.playlists as Playlist[]).filter(
          (p) => isRecord(p) && typeof p.id === 'string' && Array.isArray(p.paths),
        )
      : base.playlists,
    recents: Array.isArray(saved.recents)
      ? (saved.recents as RecentPlay[]).filter((r) => isRecord(r) && typeof r.path === 'string')
      : base.recents,
    crossfade:
      typeof saved.crossfade === 'number'
        ? Math.min(MAX_CROSSFADE, Math.max(0, saved.crossfade))
        : base.crossfade,
    gapless: saved.gapless !== false,
    eq: {
      enabled: eq.enabled === true,
      preset: typeof eq.preset === 'string' ? eq.preset : null,
      bands: bands.length === EQ_BANDS ? bands : base.eq.bands,
      preamp: typeof eq.preamp === 'number' ? eq.preamp : 0,
    },
    shuffleBySource: isRecord(saved.shuffleBySource) ? saved.shuffleBySource : {},
    layout: saved.layout === 'list' ? 'list' : 'grid',
    sort: isRecord(saved.sort)
      ? {
          key: (['title', 'artist', 'album', 'duration'] as const).includes(
            saved.sort.key as SortKey,
          )
            ? (saved.sort.key as SortKey)
            : 'title',
          descending: saved.sort.descending === true,
        }
      : base.sort,
    unplayable: isRecord(saved.unplayable) ? (saved.unplayable as MusicMemory['unplayable']) : {},
  };
}

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private windows may refuse storage; it just won't stick.
  }
}

export const useMusicStore = create<MusicMemory>()(() => parseMemory(readStorage(KEY)));

useMusicStore.subscribe((state) => writeStorage(KEY, JSON.stringify(state)));

/* ------------------------------------------------------- favourites */

export function toggleFavourite(path: string): void {
  useMusicStore.setState(({ favourites }) => {
    const { [path]: was, ...rest } = favourites;
    return { favourites: was === undefined ? { ...favourites, [path]: Date.now() } : rest };
  });
}

/* -------------------------------------------------------- playlists */

const newId = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** A name not in use yet: "New Playlist", then "New Playlist 2". */
export function freeName(name: string, playlists: Playlist[]): string {
  const taken = new Set(playlists.map((p) => p.name));
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`)) return `${name} ${n}`;
}

export function createPlaylist(name = 'New Playlist', paths: string[] = []): Playlist {
  const playlists = useMusicStore.getState().playlists;
  const playlist: Playlist = {
    id: newId(),
    name: freeName(name.trim() || 'New Playlist', playlists),
    paths: [...new Set(paths)],
    createdAt: Date.now(),
  };
  useMusicStore.setState({ playlists: [...playlists, playlist] });
  return playlist;
}

function changePlaylist(id: string, change: (playlist: Playlist) => Playlist): void {
  useMusicStore.setState(({ playlists }) => ({
    playlists: playlists.map((p) => (p.id === id ? change(p) : p)),
  }));
}

export function renamePlaylist(id: string, name: string): void {
  const trimmed = name.trim();
  if (trimmed) changePlaylist(id, (p) => ({ ...p, name: trimmed }));
}

export function deletePlaylist(id: string): void {
  useMusicStore.setState(({ playlists }) => ({ playlists: playlists.filter((p) => p.id !== id) }));
}

/** Puts back a deleted playlist where it was. */
export function restorePlaylist(playlist: Playlist, at: number): void {
  useMusicStore.setState(({ playlists }) => ({
    playlists: [...playlists.slice(0, at), playlist, ...playlists.slice(at)],
  }));
}

/** Adds the songs not on the playlist yet, and says how many that was. */
export function addToPlaylist(id: string, paths: string[]): number {
  let added = 0;
  changePlaylist(id, (p) => {
    const fresh = [...new Set(paths)].filter((path) => !p.paths.includes(path));
    added = fresh.length;
    return { ...p, paths: [...p.paths, ...fresh] };
  });
  return added;
}

export function removeFromPlaylist(id: string, path: string): void {
  changePlaylist(id, (p) => ({ ...p, paths: p.paths.filter((other) => other !== path) }));
}

export function movePlaylistSong(id: string, from: number, to: number): void {
  changePlaylist(id, (p) => {
    const paths = [...p.paths];
    const [path] = paths.splice(from, 1);
    if (path === undefined) return p;
    paths.splice(to, 0, path);
    return { ...p, paths };
  });
}

/* ---------------------------------------------------------- history */

export function recordPlayed(path: string, at = Date.now()): void {
  useMusicStore.setState(({ recents }) => ({
    recents: [{ path, at }, ...recents.filter((r) => r.path !== path)].slice(0, MAX_RECENTS),
  }));
}

/* ------------------------------------------------------------ sound */

export function setCrossfade(seconds: number): void {
  useMusicStore.setState({ crossfade: Math.min(MAX_CROSSFADE, Math.max(0, seconds)) });
}

export function setGapless(gapless: boolean): void {
  useMusicStore.setState({ gapless });
}

export function setEq(change: Partial<EqSettings>): void {
  useMusicStore.setState(({ eq }) => ({ eq: { ...eq, ...change } }));
}

/* ------------------------------------------------------ preferences */

export function setSourceShuffle(source: Source, shuffle: boolean): void {
  useMusicStore.setState(({ shuffleBySource }) => ({
    shuffleBySource: { ...shuffleBySource, [source]: shuffle },
  }));
}

export function setLayout(layout: MusicMemory['layout']): void {
  useMusicStore.setState({ layout });
}

export function setSort(key: SortKey): void {
  useMusicStore.setState(({ sort }) => ({
    sort: { key, descending: sort.key === key ? !sort.descending : false },
  }));
}

/* ------------------------------------------------- unplayable videos */

export function markUnplayable(videoId: string, code: number): void {
  useMusicStore.setState(({ unplayable }) => ({
    unplayable: { ...unplayable, [videoId]: { code, at: Date.now() } },
  }));
}

export function clearUnplayable(videoId: string): void {
  useMusicStore.setState(({ unplayable }) => {
    const { [videoId]: _removed, ...rest } = unplayable;
    return { unplayable: rest };
  });
}

/* ------------------------------------------------------ saved queue */

export interface SavedQueue {
  paths: string[];
  order: number[];
  position: number;
  time: number;
}

export function saveQueue(queue: SavedQueue | null): void {
  if (queue) writeStorage(QUEUE_KEY, JSON.stringify(queue));
  else {
    try {
      localStorage.removeItem(QUEUE_KEY);
    } catch {
      // Nothing to clear when storage is refused.
    }
  }
}

export function readSavedQueue(): SavedQueue | null {
  const raw = readStorage(QUEUE_KEY);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<SavedQueue>;
    if (
      !Array.isArray(saved.paths) ||
      !Array.isArray(saved.order) ||
      typeof saved.position !== 'number' ||
      typeof saved.time !== 'number'
    ) {
      return null;
    }
    return { paths: saved.paths, order: saved.order, position: saved.position, time: saved.time };
  } catch {
    return null;
  }
}
