import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';
import type { Cell } from '@/shell/desktop/icon-grid';

interface DesktopIconsState {
  /** Cells chosen by the user, by file name in ~/Desktop. */
  cells: Record<string, Cell>;
  setCells: (cells: Record<string, Cell>) => void;
  rename: (from: string, to: string) => void;
  /** Forgets every position so icons line up again. */
  cleanUp: () => void;
}

export const useDesktopIconsStore = create<DesktopIconsState>()(
  persist(
    (set) => ({
      cells: {},
      setCells: (cells) => set({ cells }),
      rename: (from, to) =>
        set((state) => {
          const cell = state.cells[from];
          if (!cell) return state;
          const { [from]: _old, ...cells } = state.cells;
          return { cells: { ...cells, [to]: cell } };
        }),
      cleanUp: () => set({ cells: {} }),
    }),
    {
      name: 'nimbus.desktop-icons',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ cells }) => ({ cells }),
    },
  ),
);
