/** How the Project panel shows items, kept for every Montage window. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import type { SortOrder } from './columns';

export type ProjectView = 'list' | 'icon';

/** Icon view thumbnail widths, smallest to largest. */
export const ICON_SIZES = [96, 128, 160, 208, 256] as const;

interface ProjectPrefs {
  view: ProjectView;
  sort: SortOrder;
  /** Index into ICON_SIZES. */
  iconSize: number;
  setView: (view: ProjectView) => void;
  setSort: (sort: SortOrder) => void;
  setIconSize: (size: number) => void;
}

export const useProjectPrefs = create<ProjectPrefs>()(
  persist(
    (set) => ({
      view: 'list',
      sort: { column: 'name', descending: false },
      iconSize: 1,
      setView: (view) => {
        set({ view });
      },
      setSort: (sort) => {
        set({ sort });
      },
      setIconSize: (iconSize) => {
        set({ iconSize: Math.max(0, Math.min(ICON_SIZES.length - 1, iconSize)) });
      },
    }),
    {
      name: 'nimbus.montage.project-panel',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ view, sort, iconSize }) => ({ view, sort, iconSize }),
    },
  ),
);
