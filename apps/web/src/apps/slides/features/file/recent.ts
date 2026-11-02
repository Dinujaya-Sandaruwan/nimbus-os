import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

/**
 * The presentations File › Open and Home list as Recent: every presentation
 * opened or saved, the latest first, kept across sessions and shared by
 * all Slides windows.
 */

export interface RecentFile {
  path: string;
  /** When it was last opened or saved, in milliseconds since the epoch. */
  used: number;
  pinned?: boolean;
}

const MAX_RECENT = 25;

/** `list` with `path` used at `now`: moved to the top, pinned files kept, the oldest let go. */
export function withRecentFile(
  list: readonly RecentFile[],
  path: string,
  now: number,
): RecentFile[] {
  const previous = list.find((file) => file.path === path);
  const rest = list.filter((file) => file.path !== path);
  const next = [{ ...previous, path, used: now }, ...rest];
  const pinned = next.filter((file) => file.pinned);
  const unpinned = next
    .filter((file) => !file.pinned)
    .slice(0, Math.max(0, MAX_RECENT - pinned.length));
  return next.filter((file) => file.pinned || unpinned.includes(file));
}

interface RecentFiles {
  files: RecentFile[];
  used: (path: string) => void;
  remove: (path: string) => void;
  togglePin: (path: string) => void;
}

export const useRecentFiles = create<RecentFiles>()(
  persist(
    (set) => ({
      files: [],
      used: (path) => set((state) => ({ files: withRecentFile(state.files, path, Date.now()) })),
      remove: (path) =>
        set((state) => ({ files: state.files.filter((file) => file.path !== path) })),
      togglePin: (path) =>
        set((state) => ({
          files: state.files.map((file) =>
            file.path === path ? { ...file, pinned: !file.pinned } : file,
          ),
        })),
    }),
    {
      name: 'nimbus.slides.recent-files',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ files }) => ({ files }),
    },
  ),
);

/** Pinned workbooks first, then the rest, each latest first. */
export const sortedRecent = (files: readonly RecentFile[]): RecentFile[] =>
  [...files].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.used - a.used);
