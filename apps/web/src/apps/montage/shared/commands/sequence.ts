/**
 * Commands on the active sequence that more than one panel offers: moving
 * the playhead, marks and markers, Lift and Extract, and edits from the
 * Source monitor. The Timeline and the Program monitor both call these.
 * Each reads the store, makes one edit and commits it with the name
 * Premiere gives it, so History reads the same.
 */
import {
  addClipMarker,
  addSequenceMarker,
  createMarker,
  setInPoint,
  setOutPoint,
} from '../edit/markers';
import { extract, lift } from '../edit/place';
import { nextEdit, previousEdit } from '../edit/points';
import { putSequence } from '../edit/sequence';
import { sourceEdit } from '../edit/source';
import {
  clipEnd,
  findClip,
  getSequence,
  getSource,
  sequenceDuration,
  sourceTime,
} from '../model/lookup';
import type { Id, Sequence } from '../model/types';
import {
  sequenceView,
  type Montage,
  type MontageState,
  type MontageStore,
  type SequenceView,
} from '../store/store';
import { sourcePatchOf, targetedTracks } from '../store/targets';

export interface Active {
  state: Montage;
  sequence: Sequence;
  view: SequenceView;
}

/** The active sequence and how it's viewed, or null with none open. */
export function active(store: MontageStore): Active | null {
  const state = store.getState();
  const sequence = getSequence(state.project, state.activeSequenceId);
  if (!sequence) return null;
  return { state, sequence, view: sequenceView(state, sequence.id) };
}

/** Commits `next` as the active sequence, if it changed. */
export function commitSequence(
  store: MontageStore,
  label: string,
  next: Sequence,
  extra: Partial<MontageState> = {},
): void {
  const state = store.getState();
  const project = putSequence(state.project, next);
  if (project !== state.project) state.commit(label, project);
  if (Object.keys(extra).length) state.set(extra);
}

/** Runs `edit` on the active sequence and commits what it returns. */
export function editSequence(
  store: MontageStore,
  label: string,
  run: (context: Active) => Sequence | null,
): void {
  const context = active(store);
  if (!context) return;
  const next = run(context);
  if (next) commitSequence(store, label, next);
}

/**
 * Commits an edit of the active sequence. `amend` continues the step
 * made by the last call with the same label, for drags.
 */
export function commitEdit(
  store: MontageStore,
  label: string,
  run: (sequence: Sequence) => Sequence,
  amend = false,
): void {
  const context = active(store);
  if (!context) return;
  const next = run(context.sequence);
  if (next === context.sequence) return;
  context.state.commit(label, putSequence(context.state.project, next), { amend });
}

/**
 * A drag's edits all start from the sequence as it was when the drag
 * began, so each move replaces the last instead of adding to it.
 */
export function dragEdit(store: MontageStore, label: string) {
  const start = active(store)?.sequence;
  let moved = false;
  return (run: (sequence: Sequence) => Sequence) => {
    if (!start) return;
    commitEdit(store, label, () => run(start), moved);
    moved = true;
  };
}

export function setPlayhead(store: MontageStore, frame: number): void {
  const context = active(store);
  if (!context) return;
  context.state.updateView(context.sequence.id, { playhead: Math.max(0, Math.round(frame)) });
}

/** Clips that are selected, including the rest of their links and groups. */
export function selectedClipIds(context: Active): Id[] {
  return context.state.selectedClips.filter((id) => findClip(context.sequence, id));
}

export function goToEdit(store: MontageStore, which: 'previous' | 'next'): void {
  const c = active(store);
  if (!c) return;
  const targets = targetedTracks(c.view, c.sequence);
  const frame =
    which === 'previous'
      ? previousEdit(c.sequence, c.view.playhead, targets)
      : nextEdit(c.sequence, c.view.playhead, targets);
  if (frame !== null) setPlayhead(store, frame);
}

export function step(store: MontageStore, frames: number): void {
  const c = active(store);
  if (c) setPlayhead(store, c.view.playhead + frames);
}

export function goToEnd(store: MontageStore, end: 'start' | 'end'): void {
  const c = active(store);
  if (c) setPlayhead(store, end === 'start' ? 0 : sequenceDuration(c.sequence));
}

export function markIn(store: MontageStore): void {
  editSequence(store, 'Mark In', (c) => setInPoint(c.sequence, c.view.playhead));
}

export function markOut(store: MontageStore): void {
  // The out point is after the frame showing, so marking it includes that frame.
  editSequence(store, 'Mark Out', (c) => setOutPoint(c.sequence, c.view.playhead + 1));
}

export function clearMarks(store: MontageStore, which: 'in' | 'out' | 'both'): void {
  const labels = { in: 'Clear In', out: 'Clear Out', both: 'Clear In and Out' };
  editSequence(store, labels[which], (c) => ({
    ...c.sequence,
    inPoint: which === 'out' ? c.sequence.inPoint : null,
    outPoint: which === 'in' ? c.sequence.outPoint : null,
  }));
}

/** Go to In or Out; with no mark set, the ends of the sequence are where they would be. */
export function goToMark(store: MontageStore, which: 'in' | 'out'): void {
  const c = active(store);
  if (!c) return;
  const { inPoint, outPoint } = c.sequence;
  setPlayhead(
    store,
    which === 'in' ? (inPoint ?? 0) : Math.max(0, (outPoint ?? sequenceDuration(c.sequence)) - 1),
  );
}

/** Add Marker (M): on the selected clip if one is under the playhead, else on the sequence. */
export function addMarker(store: MontageStore): void {
  const c = active(store);
  if (!c) return;
  const { playhead } = c.view;
  const clip = selectedClipIds(c)
    .map((id) => findClip(c.sequence, id))
    .find((ref) => ref && ref.clip.start <= playhead && playhead < clipEnd(ref.clip));
  if (clip) {
    const time = sourceTime(clip.clip, c.sequence, playhead);
    commitSequence(
      store,
      'Add Marker',
      addClipMarker(c.sequence, clip.clip.id, createMarker(time)),
    );
    return;
  }
  if (c.sequence.markers.some((m) => m.time === playhead)) return;
  commitSequence(store, 'Add Marker', addSequenceMarker(c.sequence, createMarker(playhead)));
}

export function goToMarker(store: MontageStore, which: 'previous' | 'next'): void {
  const c = active(store);
  if (!c) return;
  const times = c.sequence.markers.map((m) => m.time);
  const frame =
    which === 'next'
      ? times.find((t) => t > c.view.playhead)
      : times.findLast((t) => t < c.view.playhead);
  if (frame !== undefined) setPlayhead(store, frame);
}

/** The sequence's in to out, with a missing mark at the start or end. */
export function marked(sequence: Sequence): { from: number; to: number } | null {
  const { inPoint, outPoint } = sequence;
  if (inPoint === null && outPoint === null) return null;
  const from = inPoint ?? 0;
  const to = outPoint ?? sequenceDuration(sequence);
  return to > from ? { from, to } : null;
}

/** Lift (;) leaves a gap where the marked part was; Extract (') closes it. */
export function liftOrExtract(store: MontageStore, which: 'lift' | 'extract'): void {
  const c = active(store);
  const range = c && marked(c.sequence);
  if (!c || !range) return;
  const targets = targetedTracks(c.view, c.sequence);
  const next =
    which === 'lift'
      ? lift(c.sequence, range.from, range.to, targets)
      : extract(c.sequence, range.from, range.to, targets);
  commitSequence(store, which === 'lift' ? 'Lift' : 'Extract', {
    ...next,
    inPoint: null,
    outPoint: null,
  });
  c.state.updateView(c.sequence.id, { playhead: range.from });
}

/** Insert (,) and Overwrite (.): the Source monitor's marked part onto the patched tracks. */
export function editFromSource(store: MontageStore, mode: 'insert' | 'overwrite'): void {
  const c = active(store);
  if (!c) return;
  const item = getSource(c.state.project, c.state.source.itemId);
  if (!item || item.id === c.sequence.id) return;
  const patch = sourcePatchOf(c.view, c.sequence);
  const result = sourceEdit(c.state.project, c.sequence, item, patch, c.view.playhead, mode);
  if (!result) return;
  commitSequence(store, mode === 'insert' ? 'Insert' : 'Overwrite', result.sequence, {
    selectedClips: result.ids,
  });
  c.state.updateView(c.sequence.id, { playhead: result.playhead });
}
