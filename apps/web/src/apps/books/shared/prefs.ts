/** How a reader likes to read, the same for every book and window. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import type { ThemePref } from './themes';

export type FontChoice = 'publisher' | 'iowan' | 'georgia' | 'charter' | 'sans' | 'mono';
export type EpubLayout = 'single' | 'spread' | 'scroll';
export type SpeechEngine = 'natural' | 'system';
export type PdfMode = 'continuous' | 'single' | 'two';
export type LibraryFilter = 'all' | 'reading' | 'finished' | 'favourites';
export type LibrarySort = 'title' | 'author' | 'recent' | 'progress';

export const FONT_LIMITS = { min: 12, max: 32 };
export const LINE_LIMITS = { min: 1.2, max: 2.2 };
export const MARGIN_LIMITS = { min: 0, max: 96 };

export interface ReaderPrefs {
  theme: ThemePref;
  font: FontChoice;
  fontSize: number;
  lineHeight: number;
  margin: number;
  justify: boolean;
  layout: EpubLayout;
  pdfMode: PdfMode;
  pdfDark: boolean;
  speechRate: number;
  speechVoice: string | null;
  speechEngine: SpeechEngine;
  naturalVoice: string;
  filter: LibraryFilter;
  sort: LibrarySort;
}

const DEFAULTS: ReaderPrefs = {
  theme: 'system',
  font: 'publisher',
  fontSize: 18,
  lineHeight: 1.6,
  margin: 32,
  justify: false,
  layout: 'single',
  pdfMode: 'continuous',
  pdfDark: false,
  speechRate: 1,
  speechVoice: null,
  speechEngine: 'natural',
  naturalVoice: 'af_heart',
  filter: 'all',
  sort: 'recent',
};

interface PrefsStore extends ReaderPrefs {
  set: (change: Partial<ReaderPrefs>) => void;
}

export const usePrefs = create<PrefsStore>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      set: (change) => {
        set(change);
      },
    }),
    {
      name: 'nimbus.books.prefs',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ set: _set, ...prefs }) => prefs,
    },
  ),
);

export function prefsHydrated(): Promise<void> {
  if (usePrefs.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = usePrefs.persist.onFinishHydration(() => {
      stop();
      resolve();
    });
  });
}
