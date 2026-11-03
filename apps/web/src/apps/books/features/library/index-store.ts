/**
 * The library's memory of the files it has seen. A book's id comes from its
 * size and modified time, so `mv` doesn't lose its place: reading the contents
 * to fingerprint them would download every book in the pack just to list it.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';
import type { FileEntry } from '@/system/fs';

import type { BookFormat } from '../../shared/types';

export interface BookRecord {
  id: string;
  path: string;
  name: string;
  format: BookFormat;
  size: number;
  mtime: number;
  /** Read from the book when it has been opened, better than its file name. */
  title?: string;
  author?: string;
}

const stamp = (size: number, mtime: number) => `${String(size)}:${String(Math.floor(mtime))}`;

interface IndexStore {
  records: Record<string, BookRecord>;
  /** Files opened directly from outside ~/Books. */
  extras: string[];
  remember: (records: BookRecord[]) => void;
  setMetadata: (id: string, title: string, author: string) => void;
  addExtra: (path: string) => void;
  removeExtra: (path: string) => void;
}

export const useBookIndex = create<IndexStore>()(
  persist(
    (set) => ({
      records: {},
      extras: [],
      remember: (records) => {
        set((state) => {
          const next = { ...state.records };
          for (const record of records) next[record.id] = { ...next[record.id], ...record };
          return { records: next };
        });
      },
      setMetadata: (id, title, author) => {
        set((state) => {
          const record = state.records[id];
          if (!record) return state;
          return { records: { ...state.records, [id]: { ...record, title, author } } };
        });
      },
      addExtra: (path) => {
        set((state) =>
          state.extras.includes(path) ? state : { extras: [...state.extras, path] },
        );
      },
      removeExtra: (path) => {
        set((state) => ({ extras: state.extras.filter((p) => p !== path) }));
      },
    }),
    {
      name: 'nimbus.books.library',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: (state) => ({ records: state.records, extras: state.extras }),
    },
  ),
);

export function indexHydrated(): Promise<void> {
  if (useBookIndex.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useBookIndex.persist.onFinishHydration(() => {
      stop();
      resolve();
    });
  });
}

/**
 * The id for a file, reusing an earlier one when the file was renamed (same
 * size and time) or touched in place (same path and size).
 */
export function identify(
  entry: Pick<FileEntry, 'path' | 'size' | 'mtime'>,
  records: Record<string, BookRecord>,
): string {
  const id = `b${stamp(entry.size, entry.mtime)}`;
  if (records[id]) return id;
  for (const record of Object.values(records)) {
    if (record.path === entry.path && record.size === entry.size) return record.id;
  }
  return id;
}
