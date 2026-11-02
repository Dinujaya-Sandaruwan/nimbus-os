/**
 * Undo history as a list of whole-document states. Documents share every
 * buffer an edit didn't touch, so a state costs only what changed; a step
 * that changed part of a big buffer keeps a patch and hollows the older
 * buffer (see pixel-patch.ts), so going back to a state may rebuild it.
 * The list is trimmed from the oldest end by count and by memory.
 */
import { allLayers, docBuffers, isRaster, type Doc, type Layer } from './document';
import {
  fill,
  hollow,
  isHollow,
  makePatch,
  patchBytes,
  type PixelPatch,
  type Surface,
} from './pixel-patch';

export interface HistoryEntry {
  /** What the step did, e.g. "Brush Tool". */
  label: string;
  doc: Doc;
  /** How this state's buffers differ from the next state's, where known. */
  patches?: PixelPatch[];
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
  const buffers = new Set<ArrayBufferLike>();
  let total = 0;
  for (const entry of entries) {
    for (const buffer of docBuffers(entry.doc)) buffers.add(buffer);
    for (const patch of entry.patches ?? []) {
      total += patchBytes(patch);
      // A patch can outlive the state it was made with (see amend).
      buffers.add(patch.older.data.buffer);
      buffers.add(patch.newer.data.buffer);
    }
  }
  for (const buffer of buffers) total += buffer.byteLength;
  return total;
}

/** A state's big buffers, the ones worth patching. */
function surfaces(doc: Doc): Map<string, Surface[]> {
  const found = new Map<string, Surface[]>();
  const of = (layer: Layer): Surface[] => [
    ...(isRaster(layer) ? [layer.pixels] : []),
    ...(layer.mask ? [layer.mask.mask] : []),
  ];
  for (const layer of allLayers(doc.layers)) found.set(layer.id, of(layer));
  return found;
}

function surfaceSet(doc: Doc): Set<Surface> {
  const set = new Set<Surface>();
  for (const list of surfaces(doc).values()) for (const s of list) set.add(s);
  return set;
}

/** Patches between two states, hollowing what the later state no longer shows. */
function patchStep(before: Doc, after: Doc): PixelPatch[] {
  const was = surfaces(before);
  const kept = surfaceSet(after);
  const patches: PixelPatch[] = [];
  for (const [id, list] of surfaces(after)) {
    const old = was.get(id) ?? [];
    for (const [i, surface] of list.entries()) {
      const previous = old[i];
      if (!previous || previous === surface || kept.has(previous)) continue;
      if (isHollow(previous) || isHollow(surface)) continue;
      const patch = makePatch(previous, surface);
      if (patch) patches.push(patch);
    }
  }
  for (const patch of patches) hollow(patch.older);
  return patches;
}

/** Moves one step along the list, rebuilding what the state there needs. */
function step(entries: HistoryEntry[], from: number, to: number, made: Set<Surface>): void {
  const patches = entries[Math.min(from, to)]?.patches ?? [];
  if (!patches.length) return;
  const doc = entries[to]?.doc;
  if (!doc) return;
  const target = surfaceSet(doc);
  const back = to < from;
  const uses = new Map<Surface, number>();
  for (const patch of patches) {
    const source = back ? patch.newer : patch.older;
    uses.set(source, (uses.get(source) ?? 0) + 1);
  }
  for (const patch of patches) {
    const source = back ? patch.newer : patch.older;
    const dest = back ? patch.older : patch.newer;
    if (!isHollow(dest) || isHollow(source)) continue;
    const takeable = made.has(source) && !target.has(source) && uses.get(source) === 1;
    fill(dest, source, patch, back ? patch.olderData : patch.newerData, takeable);
    made.add(dest);
  }
  for (const patch of patches) {
    const source = back ? patch.newer : patch.older;
    if (!target.has(source) && !isHollow(source)) hollow(source);
  }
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
  const kept = history.entries.slice(0, history.index + 1);
  const current = kept[history.index];
  if (current) kept[history.index] = { ...current, patches: patchStep(current.doc, doc) };
  const entries = [...kept, { label, doc }];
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
  if (clamped === history.index) return history;
  const made = new Set<Surface>();
  const direction = clamped > history.index ? 1 : -1;
  for (let i = history.index; i !== clamped; i += direction) {
    step(history.entries, i, i + direction, made);
  }
  return { ...history, index: clamped };
}

export function undo(history: History): History {
  return jumpTo(history, history.index - 1);
}

export function redo(history: History): History {
  return jumpTo(history, history.index + 1);
}
