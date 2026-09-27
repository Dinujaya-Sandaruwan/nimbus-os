/**
 * Undo history as a list of whole-document states. Documents share every
 * buffer an edit didn't touch, so a state costs only what changed; the
 * list is trimmed from the oldest end by count and by the memory its
 * distinct buffers take.
 */
import { docBuffers, type Doc } from './document';

export interface HistoryEntry {
  /** What the step did, e.g. "Brush Tool". */
  label: string;
  doc: Doc;
}

export interface History {
  entries: HistoryEntry[];
  /** The entry being shown; later ones can be redone. */
  index: number;
}

export interface HistoryLimits {
  maxEntries: number;
  maxBytes: number;
}

export const DEFAULT_LIMITS: HistoryLimits = { maxEntries: 50, maxBytes: 512 * 1024 * 1024 };

export function createHistory(doc: Doc, label = 'Open'): History {
  return { entries: [{ label, doc }], index: 0 };
}

export function currentDoc(history: History): Doc {
  const entry = history.entries[history.index] ?? history.entries[0];
  if (!entry) throw new Error('History is empty');
  return entry.doc;
}

/** Bytes held by the distinct buffers of a set of states. */
export function historyBytes(entries: HistoryEntry[]): number {
  const buffers = new Set<ArrayBuffer>();
  for (const entry of entries) {
    for (const buffer of docBuffers(entry.doc)) buffers.add(buffer);
  }
  let total = 0;
  for (const buffer of buffers) total += buffer.byteLength;
  return total;
}

function trim(history: History, limits: HistoryLimits): History {
  let { entries, index } = history;
  while (
    entries.length > 1 &&
    index > 0 &&
    (entries.length > limits.maxEntries || historyBytes(entries) > limits.maxBytes)
  ) {
    entries = entries.slice(1);
    index -= 1;
  }
  return { entries, index };
}

/** Adds a step, dropping anything that could have been redone. */
export function record(
  history: History,
  label: string,
  doc: Doc,
  limits: HistoryLimits = DEFAULT_LIMITS,
): History {
  const entries = [...history.entries.slice(0, history.index + 1), { label, doc }];
  return trim({ entries, index: entries.length - 1 }, limits);
}

/**
 * Updates the current step in place, for changes that continue it (a
 * slider being dragged), or records a new one when the label differs.
 */
export function amend(
  history: History,
  label: string,
  doc: Doc,
  limits: HistoryLimits = DEFAULT_LIMITS,
): History {
  const current = history.entries[history.index];
  if (current?.label !== label || history.index === 0) return record(history, label, doc, limits);
  const entries = [...history.entries.slice(0, history.index), { label, doc }];
  return { entries, index: history.index };
}

/** Changes the current document without a new step (e.g. the active layer). */
export function replaceCurrent(history: History, doc: Doc): History {
  const entries = history.entries.slice();
  const current = entries[history.index];
  if (current) entries[history.index] = { ...current, doc };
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
