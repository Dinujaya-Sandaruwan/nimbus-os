import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import { parseHex, sameColor, toHex, type RGB } from '../engine/color';

export interface Swatch {
  name: string;
  color: RGB;
}

const named = (name: string, hex: string): Swatch => ({
  name,
  color: parseHex(hex) ?? { r: 0, g: 0, b: 0 },
});

/** The starting palette: greys, then a spread of hues light to dark. */
export const DEFAULT_SWATCHES: Swatch[] = [
  named('White', '#ffffff'),
  named('10% Gray', '#e6e6e6'),
  named('25% Gray', '#bfbfbf'),
  named('50% Gray', '#808080'),
  named('75% Gray', '#404040'),
  named('Black', '#000000'),
  named('Pure Red', '#ff0000'),
  named('Pure Orange', '#ff8000'),
  named('Pure Yellow', '#ffff00'),
  named('Pure Green', '#00ff00'),
  named('Pure Cyan', '#00ffff'),
  named('Pure Blue', '#0000ff'),
  named('Pure Violet', '#8000ff'),
  named('Pure Magenta', '#ff00ff'),
  named('Pastel Red', '#f7977a'),
  named('Pastel Orange', '#fdc68a'),
  named('Pastel Yellow', '#fff79a'),
  named('Pastel Green', '#a3d39c'),
  named('Pastel Cyan', '#6ecff6'),
  named('Pastel Blue', '#8493ca'),
  named('Pastel Violet', '#a187be'),
  named('Pastel Magenta', '#f49ac2'),
  named('Dark Red', '#9e0b0f'),
  named('Dark Orange', '#a0410d'),
  named('Dark Yellow', '#aba000'),
  named('Dark Green', '#197b30'),
  named('Dark Cyan', '#0076a3'),
  named('Dark Blue', '#0d004c'),
  named('Dark Violet', '#440e62'),
  named('Dark Magenta', '#9e005d'),
  named('Light Brown', '#c69c6d'),
  named('Medium Brown', '#8c6239'),
  named('Dark Brown', '#603913'),
  named('Skin Light', '#f2d0b5'),
  named('Skin Medium', '#c68863'),
  named('Skin Dark', '#6b4430'),
];

/** How many recently used colours the Swatches panel remembers. */
export const RECENT_LIMIT = 12;

interface SwatchState {
  swatches: Swatch[];
  recent: RGB[];
  add: (color: RGB, name?: string) => void;
  remove: (index: number) => void;
  rename: (index: number, name: string) => void;
  reset: () => void;
  /** Puts a colour at the front of the recent list. */
  used: (color: RGB) => void;
}

/** The Swatches palette, shared by every Studio window and kept across sessions. */
export const useSwatches = create<SwatchState>()(
  persist(
    (set) => ({
      swatches: DEFAULT_SWATCHES,
      recent: [],
      add: (color, name) =>
        set((state) =>
          state.swatches.some((s) => sameColor(s.color, color))
            ? state
            : { swatches: [...state.swatches, { name: name ?? toHex(color), color }] },
        ),
      remove: (index) =>
        set((state) => ({ swatches: state.swatches.filter((_, i) => i !== index) })),
      rename: (index, name) =>
        set((state) => ({
          swatches: state.swatches.map((s, i) =>
            i === index && name.trim() ? { ...s, name: name.trim() } : s,
          ),
        })),
      reset: () => set({ swatches: DEFAULT_SWATCHES }),
      used: (color) =>
        set((state) =>
          state.recent[0] && sameColor(state.recent[0], color)
            ? state
            : {
                recent: [color, ...state.recent.filter((c) => !sameColor(c, color))].slice(
                  0,
                  RECENT_LIMIT,
                ),
              },
        ),
    }),
    {
      name: 'nimbus.studio.swatches',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ swatches, recent }) => ({ swatches, recent }),
    },
  ),
);
