/** What Cinema remembers: how the viewer likes things, and where each film was left. */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

export type SubtitleColor = 'white' | 'yellow' | 'cyan';
export type SubtitleBackdrop = 'none' | 'shadow' | 'box';
export type SubtitleFont = 'system' | 'serif' | 'sinhala';
export type SubtitleOutline = 'none' | 'thin' | 'thick';
export type PictureFit = 'fit' | 'fill' | 'stretch';
export type SoundPreset = 'normal' | 'voices' | 'night';
export type LibrarySort = 'name' | 'recent' | 'length';

export interface Place {
  time: number;
  duration: number;
  at: number;
}

interface PrefsData {
  /** 0 to 2: above 1 is boosted through Web Audio. */
  volume: number;
  muted: boolean;
  speed: number;
  fit: PictureFit;
  soundPreset: SoundPreset;
  librarySort: LibrarySort;
  subtitleSize: number;
  subtitleColor: SubtitleColor;
  subtitleBackdrop: SubtitleBackdrop;
  /** How solid the box is when the backdrop is one, from 0.1 to 1. */
  subtitleBoxOpacity: number;
  subtitleFont: SubtitleFont;
  subtitleOutline: SubtitleOutline;
  /** Lifted from the bottom, as a share of the picture's height. */
  subtitleLift: number;
  /** The language last chosen, or 'off'. A new film starts in it. */
  subtitleLanguage: string;
  /** The language shown above it, or 'off'. */
  subtitleSecondLanguage: string;
  places: Record<string, Place>;
  /** When each film was last seen through to its end. */
  watched: Record<string, number>;
}

interface PrefsState extends PrefsData {
  update: (patch: Partial<PrefsData>) => void;
  savePlace: (id: string, place: Place) => void;
  forgetPlace: (id: string) => void;
  markWatched: (id: string) => void;
}

/** Height was once measured from the window's edge, and 6% was its default. It's now a raise. */
export function migratePrefs(saved: Partial<PrefsState>, version: number): Partial<PrefsState> {
  return version < 2 && saved.subtitleLift === 0.06 ? { ...saved, subtitleLift: 0 } : saved;
}

/** How subtitles look before anyone changes it, which is what Reset goes back to. */
export const PLAIN_SUBTITLES = {
  subtitleSize: 1,
  subtitleColor: 'white',
  subtitleBackdrop: 'shadow',
  subtitleBoxOpacity: 0.72,
  subtitleFont: 'system',
  subtitleOutline: 'none',
  subtitleLift: 0,
} satisfies Partial<PrefsData>;

/** Whether subtitles look as they did to begin with. Steps of a tenth don't add up exactly. */
export function isPlainSubtitles(prefs: PrefsData): boolean {
  return (
    Math.abs(prefs.subtitleSize - PLAIN_SUBTITLES.subtitleSize) < 0.001 &&
    Math.abs(prefs.subtitleBoxOpacity - PLAIN_SUBTITLES.subtitleBoxOpacity) < 0.001 &&
    Math.abs(prefs.subtitleLift - PLAIN_SUBTITLES.subtitleLift) < 0.001 &&
    prefs.subtitleColor === PLAIN_SUBTITLES.subtitleColor &&
    prefs.subtitleBackdrop === PLAIN_SUBTITLES.subtitleBackdrop &&
    prefs.subtitleFont === PLAIN_SUBTITLES.subtitleFont &&
    prefs.subtitleOutline === PLAIN_SUBTITLES.subtitleOutline
  );
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set) => ({
      volume: 1,
      muted: false,
      speed: 1,
      fit: 'fit',
      soundPreset: 'normal',
      librarySort: 'name',
      ...PLAIN_SUBTITLES,
      subtitleLanguage: 'off',
      subtitleSecondLanguage: 'off',
      places: {},
      watched: {},
      update: (patch) => set(patch),
      savePlace: (id, place) => set((state) => ({ places: { ...state.places, [id]: place } })),
      markWatched: (id) => set((state) => ({ watched: { ...state.watched, [id]: Date.now() } })),
      forgetPlace: (id) =>
        set((state) => {
          const { [id]: _gone, ...places } = state.places;
          return { places };
        }),
    }),
    {
      name: 'pepol.cinema',
      version: 2,
      storage: createJSONStorage(() => idbStorage),
      migrate: (saved, version) =>
        migratePrefs(saved as Partial<PrefsState>, version) as PrefsState,
      partialize: ({
        update: _update,
        savePlace: _save,
        forgetPlace: _forget,
        markWatched: _mark,
        ...data
      }) => data,
    },
  ),
);
