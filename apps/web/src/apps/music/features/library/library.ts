/**
 * The music library: every audio file under ~/Music, with its tags. Tags
 * are read once per file version and remembered for the session, and the
 * library rescans when anything in the folder changes.
 */
import { useEffect, useState } from 'react';

import { HEAD_SIZE, readTags, TAIL_SIZE, wantedHeadSize, type AudioTags } from '@/lib/audio-tags';
import { updateTracks, type Track } from '@/stores/player';
import { fs, fsEvents, type FileEntry } from '@/system/fs';
import { join, normalize, stem } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';

export const MUSIC_FOLDER = 'Music';

/** Sample songs made before the OS was renamed still carry its old name in their tags. */
const RENAMED_TAGS = new Map([
  ['Nimbus Sessions', 'Pepol Sessions'],
  ['Nimbus Ensemble', 'Pepol Ensemble'],
]);

/** A tag as it should show now. */
export function currentTag(tag: string | undefined): string | undefined {
  return tag === undefined ? tag : (RENAMED_TAGS.get(tag) ?? tag);
}
/** Tags larger than this (huge embedded artwork) are skipped. */
const MAX_TAG_BYTES = 16 * 1024 * 1024;
const MAX_DEPTH = 6;

export function isAudioFile(name: string): boolean {
  return typeOfName(name).category === 'audio';
}

/**
 * "01 - Night Drive.mp3" → "Night Drive". A number followed only by a
 * space must have two digits ("03 Tidal"), so "2 Become 1" keeps its name.
 */
export function titleFromName(name: string): string {
  const title = stem(name)
    .replace(/^(\d{1,3}\s*[-._]\s*|\d{2,3}\s+)/, '')
    .trim();
  return title || stem(name);
}

/** What a file's name says when the file has no tags: "Some Band - Some Song.mp3" names both. */
export function namesFromFile(name: string): { title: string; artist?: string } {
  const title = titleFromName(name);
  const at = title.indexOf(' - ');
  if (at <= 0 || at + 3 >= title.length) return { title };
  return { artist: title.slice(0, at).trim(), title: title.slice(at + 3).trim() };
}

interface Cached {
  version: string;
  /** Inode, to notice when the file is rewritten in place. */
  id: number;
  track: Track;
}

const cache = new Map<string, Cached>();

function version(entry: FileEntry): string {
  return `${entry.mtime}:${entry.size}`;
}

async function readFileTags(entry: FileEntry): Promise<AudioTags> {
  let head = await fs.readRange(entry.path, 0, HEAD_SIZE);
  const wanted = wantedHeadSize(head);
  if (wanted > head.length && wanted <= MAX_TAG_BYTES && entry.size > head.length) {
    head = await fs.readRange(entry.path, 0, wanted);
  }
  const tail =
    entry.size <= head.length
      ? head
      : await fs.readRange(entry.path, Math.max(0, entry.size - TAIL_SIZE), TAIL_SIZE);
  return readTags({ head, tail, size: entry.size });
}

async function readTrack(entry: FileEntry): Promise<Track> {
  let tags: AudioTags = {};
  try {
    tags = await readFileTags(entry);
  } catch {
    // Unreadable or odd files still appear, named after the file.
  }
  const named = namesFromFile(entry.name);
  const track: Track = {
    path: entry.path,
    title: tags.title ?? named.title,
    artist: currentTag(tags.artist ?? tags.albumArtist) ?? named.artist ?? 'Unknown Artist',
    album: currentTag(tags.album) ?? 'Unknown Album',
  };
  if (tags.albumArtist) track.albumArtist = currentTag(tags.albumArtist) ?? tags.albumArtist;
  if (tags.track) track.track = tags.track;
  if (tags.year) track.year = tags.year;
  if (tags.genre) track.genre = tags.genre;
  if (tags.duration) track.duration = tags.duration;
  if (tags.picture) {
    track.artwork = URL.createObjectURL(
      new Blob([tags.picture.data as Uint8Array<ArrayBuffer>], { type: tags.picture.mime }),
    );
  }
  return track;
}

/** A song anywhere on disk (opened from Files), read through the same cache. */
export async function loadTrack(path: string): Promise<Track | null> {
  const entry = await fs.stat(path).catch(() => null);
  if (!entry || (entry.type === 'symlink' ? entry.targetType : entry.type) !== 'file') return null;
  const cached = cache.get(entry.path);
  if (cached?.version === version(entry)) return cached.track;
  const track = await readTrack(entry);
  if (cached?.track.artwork) URL.revokeObjectURL(cached.track.artwork);
  cache.set(entry.path, { version: version(entry), id: entry.id, track });
  return track;
}

async function walk(dir: string, depth: number, out: FileEntry[]): Promise<void> {
  let entries: FileEntry[];
  try {
    entries = await fs.list(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const type = entry.type === 'symlink' ? entry.targetType : entry.type;
    if (type === 'directory' && depth < MAX_DEPTH) await walk(entry.path, depth + 1, out);
    else if (type === 'file' && isAudioFile(entry.name)) out.push(entry);
  }
}

export interface Library {
  tracks: Track[];
  /** True until the first scan finishes. */
  loading: boolean;
  folder: string;
}

export function useMusicLibrary(home: string): Library {
  const folder = join(home, MUSIC_FOLDER);
  const [state, setState] = useState<{ folder: string; tracks: Track[]; loading: boolean }>({
    folder,
    tracks: [],
    loading: true,
  });
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const run = { cancelled: false };
    // A function, so TypeScript does not assume the flag stays unchanged across awaits.
    const cancelled = () => run.cancelled;
    void (async () => {
      await fs.mkdir(folder).catch(() => undefined);
      const entries: FileEntry[] = [];
      await walk(folder, 0, entries);
      if (cancelled()) return;
      const tracks: Track[] = [];
      const changed = new Map<string, Track>();
      for (const entry of entries) {
        let cached = cache.get(entry.path);
        if (cached?.version !== version(entry)) {
          const track = await readTrack(entry);
          if (cancelled()) return;
          if (cached?.track.artwork) URL.revokeObjectURL(cached.track.artwork);
          cached = { version: version(entry), id: entry.id, track };
          cache.set(entry.path, cached);
          changed.set(entry.path, track);
        }
        tracks.push(cached.track);
      }
      if (changed.size) updateTracks(changed);
      setState({ folder, tracks, loading: false });
    })();
    return () => {
      run.cancelled = true;
    };
  }, [folder, generation]);

  // Rescan (briefly debounced) when anything under the folder changes.
  useEffect(() => {
    const root = normalize(folder);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = fsEvents.on('change', (changes) => {
      const ids = new Set(changes.files);
      const touched =
        changes.dirs.some((dir) => dir === root || dir.startsWith(`${root}/`)) ||
        (ids.size > 0 &&
          [...cache.values()].some((c) => ids.has(c.id) && c.track.path.startsWith(`${root}/`)));
      if (!touched) return;
      clearTimeout(timer);
      timer = setTimeout(() => setGeneration((g) => g + 1), 300);
    });
    return () => {
      off();
      clearTimeout(timer);
    };
  }, [folder]);

  // A different user (or first render) shows nothing until scanned.
  if (state.folder !== folder) return { tracks: [], loading: true, folder };
  return { tracks: state.tracks, loading: state.loading, folder };
}
