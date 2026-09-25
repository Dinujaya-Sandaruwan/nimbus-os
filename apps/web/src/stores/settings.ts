import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_WALLPAPER } from '@/assets/wallpapers';
import { idbStorage } from '@/lib/idb-storage';

export type Appearance = 'light' | 'dark' | 'auto';

export const ACCENTS = {
  blue: 217,
  purple: 262,
  pink: 330,
  red: 356,
  orange: 25,
  yellow: 44,
  green: 142,
  teal: 178,
  graphite: -1,
} as const;

export type Accent = keyof typeof ACCENTS;

export type DockPosition = 'bottom' | 'left' | 'right';

export type AlertSound = 'chime' | 'glass' | 'pop' | 'pluck' | 'bloop' | 'drop';

export interface SettingsState {
  appearance: Appearance;
  accent: Accent;
  wallpaper: string;
  /** Screen brightness between 0.3 and 1 (applied as a dimming layer). */
  brightness: number;
  /** Output volume between 0 and 1. */
  volume: number;
  muted: boolean;
  soundEffects: boolean;
  /** Played for notifications and alerts. */
  alertSound: AlertSound;
  /** Suppresses notification banners and sounds. */
  doNotDisturb: boolean;
  reduceMotion: boolean;
  reduceTransparency: boolean;
  use24HourClock: boolean;
  showSeconds: boolean;
  /** Dock icon size in pixels. */
  dockSize: number;
  dockMagnification: boolean;
  /** Icon size under the pointer when magnification is on. */
  dockMagnifiedSize: number;
  dockPosition: DockPosition;
  dockAutohide: boolean;
  /** App ids pinned to the dock, in order. */
  dockApps: string[];
  /** Whether the first-login welcome has been shown. */
  welcomed: boolean;
  /** Custom key bindings, overriding the defaults by action name. */
  shortcuts: Record<string, string>;
  update: (patch: Partial<Omit<SettingsState, 'update' | 'reset'>>) => void;
  reset: () => void;
}

type SettingsData = Omit<SettingsState, 'update' | 'reset'>;

export const DEFAULT_SETTINGS: SettingsData = {
  appearance: 'auto',
  accent: 'blue',
  wallpaper: DEFAULT_WALLPAPER,
  brightness: 1,
  volume: 0.6,
  muted: false,
  soundEffects: true,
  alertSound: 'chime',
  doNotDisturb: false,
  reduceMotion: false,
  reduceTransparency: false,
  use24HourClock: false,
  showSeconds: false,
  dockSize: 52,
  dockMagnification: true,
  dockMagnifiedSize: 84,
  dockPosition: 'bottom',
  dockAutohide: false,
  dockApps: ['files', 'launcher', 'terminal', 'editor', 'appcenter', 'web', 'settings'],
  welcomed: false,
  shortcuts: {},
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'nimbus.settings',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ update: _update, reset: _reset, ...data }) => data,
    },
  ),
);

/** Resolves once persisted settings have been loaded from IndexedDB. */
export function settingsHydrated(): Promise<void> {
  if (useSettingsStore.persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const off = useSettingsStore.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}
