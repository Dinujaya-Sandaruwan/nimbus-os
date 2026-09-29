/**
 * The Effects panel's own collection, kept in local storage for every
 * Montage window: the effects and transitions marked as favourites, and
 * the effect presets saved from Effect Controls.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { PRESET_TYPES, type EffectPreset } from '../edit/presets';
import type { Id } from '../model/types';

/** An effect's or transition's key among the favourites, e.g. `effect:gaussian-blur`. */
export const favouriteKey = (kind: 'effect' | 'transition', type: string) => `${kind}:${type}`;

interface EffectLibrary {
  favourites: readonly string[];
  /** Adds `key` to the favourites, or takes it out if it's there. */
  toggleFavourite: (key: string) => void;
  presets: readonly EffectPreset[];
  addPreset: (preset: EffectPreset) => void;
  removePreset: (id: Id) => void;
  renamePreset: (id: Id, name: string) => void;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Presets as stored, without any that aren't whole. */
function presets(value: unknown): EffectPreset[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item: unknown): item is EffectPreset => {
    const p = item as Partial<EffectPreset> | null;
    return (
      typeof p?.id === 'string' &&
      typeof p.name === 'string' &&
      (p.category === 'video' || p.category === 'audio') &&
      PRESET_TYPES.some((t) => t.id === p.type) &&
      Array.isArray(p.effects)
    );
  });
}

export const useEffectLibrary = create<EffectLibrary>()(
  persist(
    (set, get) => ({
      favourites: [],
      toggleFavourite: (key) => {
        const { favourites } = get();
        set({
          favourites: favourites.includes(key)
            ? favourites.filter((k) => k !== key)
            : [...favourites, key],
        });
      },
      presets: [],
      addPreset: (preset) => {
        set({ presets: [...get().presets, preset] });
      },
      removePreset: (id) => {
        set({ presets: get().presets.filter((p) => p.id !== id) });
      },
      renamePreset: (id, name) => {
        set({ presets: get().presets.map((p) => (p.id === id ? { ...p, name } : p)) });
      },
    }),
    {
      name: 'nimbus.montage.effects',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ favourites, presets }) => ({ favourites, presets }),
      merge: (stored, current) => {
        const saved = stored as { favourites?: unknown; presets?: unknown } | undefined;
        return {
          ...current,
          favourites: strings(saved?.favourites),
          presets: presets(saved?.presets),
        };
      },
    },
  ),
);
