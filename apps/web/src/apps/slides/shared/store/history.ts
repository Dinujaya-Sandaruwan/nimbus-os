/** Undo as a list of whole presentations, which share all they didn't change. */
import type { Deck } from '../model/types';

export interface History {
  past: { deck: Deck; label: string }[];
  future: { deck: Deck; label: string }[];
  /** While set, further edits with the same key join the last undo step. */
  coalesce: string | null;
}

export const LIMIT = 200;

export const emptyHistory = (): History => ({ past: [], future: [], coalesce: null });

export function record(
  history: History,
  before: Deck,
  label: string,
  coalesce: string | null = null,
): History {
  if (coalesce && history.coalesce === coalesce) return { ...history, future: [] };
  const past = [...history.past, { deck: before, label }];
  if (past.length > LIMIT) past.shift();
  return { past, future: [], coalesce };
}

export function undo(history: History, current: Deck): { history: History; deck: Deck } | null {
  const last = history.past[history.past.length - 1];
  if (!last) return null;
  return {
    deck: last.deck,
    history: {
      past: history.past.slice(0, -1),
      future: [...history.future, { deck: current, label: last.label }],
      coalesce: null,
    },
  };
}

export function redo(history: History, current: Deck): { history: History; deck: Deck } | null {
  const next = history.future[history.future.length - 1];
  if (!next) return null;
  return {
    deck: next.deck,
    history: {
      past: [...history.past, { deck: current, label: next.label }],
      future: history.future.slice(0, -1),
      coalesce: null,
    },
  };
}
