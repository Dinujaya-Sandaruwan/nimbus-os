/**
 * The Effects panel's own collection, kept in local storage for every
 * Montage window: the effects and transitions marked as favourites.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** An effect's or transition's key among the favourites, e.g. `effect:gaussian-blur`. */
export const favouriteKey = (kind: 'effect' | 'transition', type: string) => `${kind}:${type}`;

interface EffectLibrary {
  favourites: readonly string[];
  /** Adds `key` to the favourites, or takes it out if it's there. */
  toggleFavourite: (key: string) => void;
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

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
    }),
    {
      name: 'nimbus.montage.effects',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ favourites }) => ({ favourites }),
      merge: (stored, current) => ({
        ...current,
        favourites: strings((stored as { favourites?: unknown } | undefined)?.favourites),
      }),
    },
  ),
);
