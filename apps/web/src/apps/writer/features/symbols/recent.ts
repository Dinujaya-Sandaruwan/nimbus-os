import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import { DEFAULT_RECENT, withRecent } from './symbols';

interface RecentSymbols {
  symbols: string[];
  used: (symbol: string) => void;
}

/** The symbols the Symbol button offers, most recently used first, kept across sessions. */
export const useRecentSymbols = create<RecentSymbols>()(
  persist(
    (set) => ({
      symbols: [...DEFAULT_RECENT],
      used: (symbol) => set((state) => ({ symbols: withRecent(state.symbols, symbol) })),
    }),
    {
      name: 'nimbus.writer.recent-symbols',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ symbols }) => ({ symbols }),
    },
  ),
);
