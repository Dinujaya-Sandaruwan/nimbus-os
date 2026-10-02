/**
 * What the games remember between sessions: high score tables, whether
 * each game's sound is on, and small per-game preferences (difficulty,
 * last level, …). Kept in IndexedDB like the system settings.
 */
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';
import { useSessionStore } from '@/stores/session';

import { usePilot } from './pilot';

export interface ScoreEntry {
  name: string;
  score: number;
  /** When it was set, in ms since the epoch. */
  date: number;
  /** Extra context shown in the table, e.g. "Level 7" or "Expert". */
  detail?: string;
}

export interface ScoreOptions {
  /** Times and move counts, where less is better. */
  lowerIsBetter?: boolean;
  detail?: string;
  /** Tables kept apart within a game, e.g. one per difficulty. */
  table?: string;
}

/** Entries kept in each table. */
export const TABLE_SIZE = 10;

interface GamesState {
  /** Score tables by key: the game id, or "id:table". */
  scores: Record<string, ScoreEntry[]>;
  /** Games whose sound was turned off. */
  muted: Record<string, boolean>;
  prefs: Record<string, Record<string, unknown>>;

  /**
   * Adds a score to its table if it makes it; returns its place (0 is the
   * best), or -1 when it did not make the table.
   */
  record: (game: string, score: number, options?: ScoreOptions) => number;
  clearScores: (game: string, table?: string) => void;
  toggleSound: (game: string) => void;
  setPref: (game: string, key: string, value: unknown) => void;
}

export function tableKey(game: string, table?: string): string {
  return table ? `${game}:${table}` : game;
}

export const useGamesStore = create<GamesState>()(
  persist(
    (set, get) => ({
      scores: {},
      muted: {},
      prefs: {},

      record(game, score, options = {}) {
        const key = tableKey(game, options.table);
        const entry: ScoreEntry = {
          name: useSessionStore.getState().displayName || 'Player',
          score,
          date: Date.now(),
          detail: options.detail,
        };
        const better = (a: ScoreEntry, b: ScoreEntry) =>
          options.lowerIsBetter ? a.score - b.score : b.score - a.score;
        // Ties go to the earlier score, as in the arcades.
        const table = [...(get().scores[key] ?? []), entry].sort(
          (a, b) => better(a, b) || a.date - b.date,
        );
        const place = table.indexOf(entry);
        if (place >= TABLE_SIZE) return -1;
        set((state) => ({
          scores: { ...state.scores, [key]: table.slice(0, TABLE_SIZE) },
        }));
        return place;
      },
      clearScores(game, table) {
        set((state) => {
          const { [tableKey(game, table)]: _removed, ...scores } = state.scores;
          return { scores };
        });
      },
      toggleSound(game) {
        set((state) => ({ muted: { ...state.muted, [game]: !state.muted[game] } }));
      },
      setPref(game, key, value) {
        set((state) => ({
          prefs: { ...state.prefs, [game]: { ...state.prefs[game], [key]: value } },
        }));
      },
    }),
    {
      name: 'nimbus.games',
      version: 1,
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ scores, muted, prefs }) => ({ scores, muted, prefs }),
    },
  ),
);

const EMPTY: ScoreEntry[] = [];

/** A game's score table, updating as scores are added. */
export function useScores(game: string, table?: string): ScoreEntry[] {
  return useGamesStore((s) => s.scores[tableKey(game, table)] ?? EMPTY);
}

/** The best score in a table, or null before any. */
export function useBestScore(game: string, table?: string): number | null {
  return useGamesStore((s) => s.scores[tableKey(game, table)]?.[0]?.score ?? null);
}

/** A saved preference, or `fallback` before one is saved. */
export function usePref<T>(game: string, key: string, fallback: T): [T, (value: T) => void] {
  const value = useGamesStore((s) => s.prefs[game]?.[key]) as T | undefined;
  const setPref = useGamesStore((s) => s.setPref);
  return [value ?? fallback, (next: T) => setPref(game, key, next)];
}

const NOT_RECORDED = () => -1;

/**
 * Adds a finished game's score to its table; see `record`. Games a pilot
 * played don't count.
 */
export function useRecordScore(): GamesState['record'] {
  const record = useGamesStore((s) => s.record);
  return usePilot() ? NOT_RECORDED : record;
}
