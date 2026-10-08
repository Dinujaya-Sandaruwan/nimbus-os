import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';
import { useSessionStore } from '@/stores/session';

/**
 * Excel Options that hold for every Sheets window, kept across sessions:
 * the user name saves are signed with, the font new workbooks start in,
 * the gridline colour, and whether saving as CSV warns that features are
 * lost.
 */

export interface SheetsOptions {
  /** Empty for the signed-in user's name. */
  userName: string;
  /** Hex, as "#d4d4d4"; empty for automatic. */
  gridlineColor: string;
  csvWarning: boolean;
}

export const DEFAULT_OPTIONS: SheetsOptions = {
  userName: '',
  gridlineColor: '',
  csvWarning: true,
};

interface OptionsStore extends SheetsOptions {
  change: (patch: Partial<SheetsOptions>) => void;
}

export const useSheetsOptions = create<OptionsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_OPTIONS,
      change: (patch) => set(patch),
    }),
    {
      name: 'nimbus.sheets.options',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ userName, gridlineColor, csvWarning }) => ({
        userName,
        gridlineColor,
        csvWarning,
      }),
    },
  ),
);

/** The name saves and notes are signed with: Excel Options' user name, else the signed-in user's. */
export const authorName = (): string =>
  useSheetsOptions.getState().userName.trim() || useSessionStore.getState().displayName;
