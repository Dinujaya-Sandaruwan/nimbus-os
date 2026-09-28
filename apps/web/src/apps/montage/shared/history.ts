/**
 * Undo history as a list of whole-project states. Projects share every
 * part an edit didn't touch, so each state costs only what changed; the
 * oldest states are dropped past a limit.
 */
import type { Project } from './model/types';

export interface HistoryEntry {
  /** What the step did, e.g. "Razor". */
  label: string;
  project: Project;
}

export interface History {
  entries: HistoryEntry[];
  /** The entry being shown; later ones can be redone. */
  index: number;
}

export const MAX_ENTRIES = 100;

export function createHistory(project: Project, label = 'Open'): History {
  return { entries: [{ label, project }], index: 0 };
}

export function currentProject(history: History): Project {
  const entry = history.entries[history.index] ?? history.entries[0];
  if (!entry) throw new Error('History is empty');
  return entry.project;
}

/** Adds a step, dropping anything that could have been redone. */
export function record(
  history: History,
  label: string,
  project: Project,
  maxEntries = MAX_ENTRIES,
): History {
  const entries = [...history.entries.slice(0, history.index + 1), { label, project }];
  const drop = Math.max(0, entries.length - maxEntries);
  return { entries: entries.slice(drop), index: entries.length - 1 - drop };
}

/**
 * Updates the current step in place, for changes that continue it (a
 * slider being dragged), or records a new one when the label differs.
 */
export function amend(
  history: History,
  label: string,
  project: Project,
  maxEntries = MAX_ENTRIES,
): History {
  const current = history.entries[history.index];
  if (current?.label !== label || history.index === 0)
    return record(history, label, project, maxEntries);
  const entries = [...history.entries.slice(0, history.index), { label, project }];
  return { entries, index: history.index };
}

export function canUndo(history: History): boolean {
  return history.index > 0;
}

export function canRedo(history: History): boolean {
  return history.index < history.entries.length - 1;
}

export function jumpTo(history: History, index: number): History {
  const clamped = Math.max(0, Math.min(history.entries.length - 1, index));
  return clamped === history.index ? history : { ...history, index: clamped };
}

export function undo(history: History): History {
  return jumpTo(history, history.index - 1);
}

export function redo(history: History): History {
  return jumpTo(history, history.index + 1);
}
