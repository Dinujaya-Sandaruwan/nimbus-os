/**
 * Montage's preferences, shared by every window: what new projects start
 * with, and how often projects are saved automatically. Kept in local
 * storage so a new window has them before it makes its project.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { DEFAULT_PROJECT_SETTINGS } from './model/create';
import type { ProjectSettings } from './model/types';

export interface Preferences {
  /** Settings a new project starts with. */
  newProject: ProjectSettings;
  autosave: boolean;
  /** Minutes between automatic saves. */
  autosaveMinutes: number;
  /** Automatic saves kept per project; older ones are deleted. */
  autosaveVersions: number;
}

export const DEFAULT_PREFERENCES: Preferences = {
  newProject: DEFAULT_PROJECT_SETTINGS,
  autosave: true,
  autosaveMinutes: 5,
  autosaveVersions: 10,
};

const clamp = (value: unknown, min: number, max: number, fallback: number, step = 1) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value / step) * step))
    : fallback;

/** `value` made sensible, whatever was stored or typed. */
export function cleanPreferences(value: Partial<Preferences>): Preferences {
  const d = DEFAULT_PREFERENCES;
  const project: Partial<ProjectSettings> = value.newProject ?? {};
  const seconds = (key: keyof ProjectSettings) =>
    clamp(project[key], 0.1, 3600, d.newProject[key], 0.01);
  return {
    newProject: {
      stillDuration: seconds('stillDuration'),
      videoTransitionDuration: seconds('videoTransitionDuration'),
      audioTransitionDuration: seconds('audioTransitionDuration'),
    },
    autosave: typeof value.autosave === 'boolean' ? value.autosave : d.autosave,
    autosaveMinutes: clamp(value.autosaveMinutes, 1, 120, d.autosaveMinutes),
    autosaveVersions: clamp(value.autosaveVersions, 1, 100, d.autosaveVersions),
  };
}

interface PreferencesStore extends Preferences {
  update: (patch: Partial<Preferences>) => void;
}

export const usePreferences = create<PreferencesStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_PREFERENCES,
      update: (patch) => {
        set(cleanPreferences({ ...get(), ...patch }));
      },
    }),
    {
      name: 'nimbus.montage.preferences',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ newProject, autosave, autosaveMinutes, autosaveVersions }) => ({
        newProject,
        autosave,
        autosaveMinutes,
        autosaveVersions,
      }),
      merge: (stored, current) => ({
        ...current,
        ...cleanPreferences(stored as Partial<Preferences>),
      }),
    },
  ),
);
