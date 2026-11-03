import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_WALLPAPERS } from '@/assets/wallpapers';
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
  /** The picture shown in the light theme. */
  wallpaperLight: string;
  /** The picture shown in the dark theme. */
  wallpaperDark: string;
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
  wallpaperLight: DEFAULT_WALLPAPERS.light,
  wallpaperDark: DEFAULT_WALLPAPERS.dark,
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
  dockApps: [
    'files',
    'launcher',
    'web',
    'writer',
    'sheets',
    'slides',
    'studio',
    'montage',
    'viewer',
    'music',
    'cinema',
    'books',
    'editor',
    'terminal',
    'monitor',
    'appcenter',
    'settings',
  ],
  welcomed: false,
  shortcuts: {},
};

/** The wallpaper everyone had before the two themes got their own. */
const OLD_DEFAULT_WALLPAPER = 'aurora';

/** The dock everyone started with before it was filled. */
const OLD_DEFAULT_DOCK = [
  'files',
  'launcher',
  'terminal',
  'editor',
  'appcenter',
  'web',
  'settings',
];

/**
 * Brings a saved dock up to the fuller default. A dock nobody changed takes the
 * new default as it is. A customised one keeps its pins and order, and each new
 * app goes after its nearest default neighbour. Apps from the old default that
 * are missing stay out: the user removed those on purpose.
 */
/** Cinema sits beside Music, or at the end if Music isn't pinned. */
function pinCinema(saved: string[]): string[] {
  if (saved.includes('cinema')) return saved;
  const music = saved.indexOf('music');
  if (music < 0) return [...saved, 'cinema'];
  return [...saved.slice(0, music + 1), 'cinema', ...saved.slice(music + 1)];
}

function addNewDockPins(saved: string[]): string[] {
  if (saved.join() === OLD_DEFAULT_DOCK.join()) return DEFAULT_SETTINGS.dockApps;
  const pins = [...saved];
  DEFAULT_SETTINGS.dockApps.forEach((id, index, defaults) => {
    if (OLD_DEFAULT_DOCK.includes(id) || pins.includes(id)) return;
    const neighbour = defaults.slice(0, index).findLast((other) => pins.includes(other));
    pins.splice(neighbour ? pins.indexOf(neighbour) + 1 : 0, 0, id);
  });
  return pins;
}

/**
 * Settings saved before version 2 hold one wallpaper for both themes. The old
 * default moves to the new pair, a picture the user chose stays in both themes,
 * and Dunes keeps the night version it already turned into in the dark.
 *
 * Settings saved before version 4 get Cinema on the dock, once.
 *
 * Settings saved before version 3 get the new dock pins. This runs once, so an
 * app the user unpins afterwards stays unpinned.
 */
export function migrateSettings(saved: unknown, version: number): SettingsData {
  const { wallpaper, ...data } = saved as SettingsData & { wallpaper?: string };
  const migrated: SettingsData = { ...DEFAULT_SETTINGS, ...data };
  if (version < 2 && wallpaper && wallpaper !== OLD_DEFAULT_WALLPAPER) {
    migrated.wallpaperLight = wallpaper;
    migrated.wallpaperDark =
      wallpaper === DEFAULT_WALLPAPERS.light ? DEFAULT_WALLPAPERS.dark : wallpaper;
  }
  if (version < 3) migrated.dockApps = addNewDockPins(migrated.dockApps);
  if (version < 4) migrated.dockApps = pinCinema(migrated.dockApps);
  return migrated;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'nimbus.settings',
      version: 4,
      migrate: migrateSettings,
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
