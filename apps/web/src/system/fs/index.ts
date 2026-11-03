/**
 * The Linux filesystem as seen by apps. Calls go to the emulator worker,
 * which reads and writes the guest's 9p root directly, using the signed-in
 * user's permissions.
 */
import { useEffect, useState } from 'react';

import { Emitter } from '@/lib/emitter';
import { useSessionStore } from '@/stores/session';

import { machine } from '../vm/machine';
import type { Credentials, FileEntry, FsChanges } from '../vm/worker/types';

import { listingCache } from './listing-cache';
import { normalize } from './paths';

export type { FileEntry, FsChanges };

function who(): Credentials {
  const { uid, gids } = useSessionStore.getState();
  return { uid, gids };
}

/** Change notifications, re-emitted from the machine. */
export const fsEvents = new Emitter<{ change: FsChanges }>();
machine.events.on('fs', (changes) => {
  listingCache.apply(changes);
  fsEvents.emit('change', changes);
});

// What one account may see says nothing about the next.
useSessionStore.subscribe((session, before) => {
  if (session.uid !== before.uid) listingCache.clear();
});

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const fs = {
  home(): string {
    const user = useSessionStore.getState().user;
    return user === 'root' ? '/root' : `/home/${user}`;
  },
  stat: (path: string) => machine.call('fsStat', normalize(path)),
  list: (path: string) => machine.call('fsList', normalize(path), who()),
  read: (path: string) => machine.call('fsRead', normalize(path), who()),
  /** Reads up to `length` bytes starting at `offset`. */
  readRange: (path: string, offset: number, length: number) =>
    machine.call('fsRead', normalize(path), who(), { offset, length }),
  /** Where a film stored in pieces can be played from; null for any other file. */
  streamUrl: (path: string) => machine.call('fsStreamUrl', normalize(path), who()),
  async readText(path: string): Promise<string> {
    return decoder.decode(await fs.read(path));
  },
  write(path: string, data: Uint8Array | string) {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    return machine.callWithTransfer('fsWrite', [bytes.buffer], normalize(path), bytes, who());
  },
  mkdir: (path: string) => machine.call('fsMkdir', normalize(path), who()),
  rename: (from: string, to: string) =>
    machine.call('fsRename', normalize(from), normalize(to), who()),
  copy: (from: string, to: string) => machine.call('fsCopy', normalize(from), normalize(to), who()),
  remove: (path: string) => machine.call('fsRemove', normalize(path), who()),
  chmod: (path: string, mode: number) => machine.call('fsChmod', normalize(path), mode, who()),
  search: (query: string, roots: string[], limit = 50) =>
    machine.call('fsSearch', query, roots, limit, who()),
  usage: () => machine.call('fsUsage'),
};

export interface DirectoryState {
  entries: FileEntry[];
  /** True only while there's nothing to show yet, so an empty result is never a guess. */
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

const NOTHING: FileEntry[] = [];

/** Whether a new listing would draw the same as the old one. */
function sameListing(a: FileEntry[], b: FileEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every((entry, index) => {
      const other = b[index];
      return (
        other?.id === entry.id &&
        other.name === entry.name &&
        other.mtime === entry.mtime &&
        other.size === entry.size &&
        other.mode === entry.mode &&
        other.uid === entry.uid
      );
    })
  );
}

/**
 * Lists a folder and keeps the listing up to date as files change. A folder
 * seen before draws at once from the cache, then checks for news; another
 * folder's files are never shown while this one's are on their way.
 */
export function useDirectory(path: string | null): DirectoryState {
  const target = path === null ? null : normalize(path);
  const [loaded, setLoaded] = useState<{
    path: string;
    entries: FileEntry[];
    error: string | null;
  } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (target === null) return;
    let cancelled = false;
    fs.list(target).then(
      (entries) => {
        const known = listingCache.get(target);
        const next = known && sameListing(known, entries) ? known : entries;
        listingCache.set(target, next);
        if (!cancelled) setLoaded({ path: target, entries: next, error: null });
      },
      (error: unknown) => {
        listingCache.forget(target);
        if (!cancelled) {
          setLoaded({
            path: target,
            entries: NOTHING,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [target, version]);

  const current = loaded?.path === target ? loaded : null;
  const cached = !current && target !== null ? listingCache.get(target) : null;
  const entries = current?.entries ?? cached ?? NOTHING;

  useEffect(() => {
    if (target === null) return;
    return fsEvents.on('change', (changes) => {
      const ids = new Set(changes.files);
      if (changes.dirs.includes(target) || entries.some((entry) => ids.has(entry.id))) {
        setVersion((v) => v + 1);
      }
    });
  }, [target, entries]);

  return {
    entries,
    error: current?.error ?? null,
    loading: !current && !cached,
    refresh: () => setVersion((v) => v + 1),
  };
}

/* ---------------------------------------------------------- reading ahead */

const QUEUE_LIMIT = 200;
const waiting: { path: string; depth: number }[] = [];
let reading = false;

async function readAhead(): Promise<void> {
  if (reading) return;
  reading = true;
  for (let next = waiting.shift(); next; next = waiting.shift()) {
    if (next.depth === 0 && listingCache.has(next.path)) continue;
    try {
      const entries = await fs.list(next.path);
      listingCache.set(next.path, entries);
      if (next.depth > 0) {
        const depth = next.depth - 1;
        waiting.push(...foldersIn(entries).map((folder) => ({ path: folder, depth })));
        waiting.length = Math.min(waiting.length, QUEUE_LIMIT);
      }
    } catch {
      // A folder it can't read has nothing to remember. Opening it will say why.
    }
  }
  reading = false;
}

/** The folders in a listing worth reading ahead: not hidden ones. */
export function foldersIn(entries: FileEntry[]): string[] {
  return entries
    .filter((entry) => entry.type === 'directory' && !entry.name.startsWith('.'))
    .map((entry) => entry.path);
}

/**
 * Reads folders into the cache ahead of time, most recently asked for first,
 * one at a time so a slow machine isn't kept any busier. `depth` goes on into
 * the folders found inside, that many levels down.
 */
export function prefetchFolders(paths: string[], depth = 0): void {
  const wanted = paths
    .map(normalize)
    .filter((path) => depth > 0 || !listingCache.has(path))
    .map((path) => ({ path, depth }));
  if (!wanted.length) return;
  const asked = new Set(wanted.map((item) => item.path));
  const others = waiting.filter((item) => !asked.has(item.path));
  waiting.splice(0, waiting.length, ...wanted, ...others);
  waiting.length = Math.min(waiting.length, QUEUE_LIMIT);
  void readAhead();
}
