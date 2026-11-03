/**
 * Finds the books: everything under ~/Books plus files opened directly. Scans
 * again whenever something changes in those folders. Titles come from the file
 * name at first, since reading a packed book would download it; opening a book
 * replaces them with what the book says about itself.
 */
import { useEffect, useMemo, useState } from 'react';

import { bookFromName, isBook } from '@/system/books/covers';
import { fs, fsEvents, type FileEntry } from '@/system/fs';
import { dirname, join } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { BookError } from '../../shared/errors';
import { booksHydrated, useBooksStore } from '../../shared/store';
import { emptyBookState } from '../../shared/types';

import { identify, indexHydrated, useBookIndex, type BookRecord } from './index-store';
import type { ShelfBook } from './sort';

const MAX_DEPTH = 6;
const RESCAN_DELAY = 400;

/** Every book file under a folder, ignoring hidden ones such as .covers. */
async function walk(dir: string, depth: number, out: FileEntry[]): Promise<void> {
  let entries: FileEntry[];
  try {
    entries = await fs.list(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    if (entry.type === 'directory' || entry.targetType === 'directory') {
      if (depth < MAX_DEPTH) await walk(entry.path, depth + 1, out);
    } else if (isBook(entry)) {
      out.push(entry);
    }
  }
}

function recordFor(entry: FileEntry, records: Record<string, BookRecord>): BookRecord {
  const id = identify(entry, records);
  return {
    id,
    path: entry.path,
    name: entry.name,
    format: typeOfEntry(entry).category === 'pdf' ? 'pdf' : 'epub',
    size: entry.size,
    mtime: entry.mtime,
  };
}

export function booksFolder(): string {
  return join(fs.home(), 'Books');
}

/** The record for one file, kept in the library from then on. */
export async function recordFile(path: string): Promise<{ entry: FileEntry; record: BookRecord }> {
  await indexHydrated();
  const entry = await fs.stat(path);
  if (!entry) throw new BookError('missing', 'This book is no longer where it was.');
  const index = useBookIndex.getState();
  const record = recordFor(entry, index.records);
  index.remember([record]);
  const folder = booksFolder();
  if (!path.startsWith(`${folder}/`)) index.addExtra(path);
  return { entry, record };
}

export interface LibraryState {
  books: ShelfBook[];
  /** The first scan hasn't finished yet. */
  loading: boolean;
  entries: Map<string, FileEntry>;
}

export function useLibrary(): LibraryState {
  const [found, setFound] = useState<{ records: BookRecord[]; entries: FileEntry[] } | null>(null);
  const states = useBooksStore((state) => state.books);
  const titles = useBookIndex((state) => state.records);

  useEffect(() => {
    let alive = true;
    let scanning = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const watched = new Set<string>();

    const scan = async () => {
      if (scanning) {
        again = true;
        return;
      }
      scanning = true;
      try {
        await Promise.all([indexHydrated(), booksHydrated()]);
        const folder = booksFolder();
        watched.clear();
        watched.add(folder);
        const out: FileEntry[] = [];
        await walk(folder, 0, out);
        const index = useBookIndex.getState();
        for (const path of index.extras) {
          watched.add(dirname(path));
          if (out.some((entry) => entry.path === path)) continue;
          const entry = await fs.stat(path).catch(() => null);
          if (entry) out.push(entry);
          else index.removeExtra(path);
        }
        // The same file reached by two paths is one book, and the first path found is the one kept.
        const records = [
          ...new Map(
            out.toReversed().map((entry) => {
              const record = recordFor(entry, index.records);
              return [record.id, record] as const;
            }),
          ).values(),
        ].reverse();
        index.remember(records);
        if (alive) setFound({ records, entries: out });
      } finally {
        scanning = false;
        if (again && alive) {
          again = false;
          void scan();
        }
      }
    };

    void scan();
    const stop = fsEvents.on('change', (changes) => {
      const relevant = changes.dirs.some(
        (dir) => [...watched].some((root) => dir === root || dir.startsWith(`${root}/`)),
      );
      if (!relevant) return;
      clearTimeout(timer);
      timer = setTimeout(() => void scan(), RESCAN_DELAY);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      stop();
    };
  }, []);

  return useMemo(() => {
    const entries = new Map<string, FileEntry>();
    const books = (found?.records ?? []).map((record, i): ShelfBook => {
      const named = bookFromName(record.name);
      const known = titles[record.id];
      const entry = found?.entries[i];
      if (entry) entries.set(record.id, entry);
      return {
        id: record.id,
        path: record.path,
        name: record.name,
        format: record.format,
        title: known?.title ?? named.title,
        author: known?.author ?? named.author ?? '',
        size: record.size,
        mtime: record.mtime,
        state: states[record.id] ?? emptyBookState(),
      };
    });
    return { books, entries, loading: found === null };
  }, [found, states, titles]);
}
