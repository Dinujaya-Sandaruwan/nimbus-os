/** Projects opened or saved lately, newest first, kept for every Montage window. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

export const MAX_RECENT = 10;

interface RecentProjects {
  paths: string[];
  add: (path: string) => void;
  remove: (path: string) => void;
  clear: () => void;
}

export function withRecent(paths: readonly string[], path: string): string[] {
  return [path, ...paths.filter((p) => p !== path)].slice(0, MAX_RECENT);
}

export const useRecentProjects = create<RecentProjects>()(
  persist(
    (set) => ({
      paths: [],
      add: (path) => {
        set((state) => ({ paths: withRecent(state.paths, path) }));
      },
      remove: (path) => {
        set((state) => ({ paths: state.paths.filter((p) => p !== path) }));
      },
      clear: () => {
        set({ paths: [] });
      },
    }),
    {
      name: 'nimbus.montage.recent-projects',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ paths }) => ({ paths }),
    },
  ),
);
