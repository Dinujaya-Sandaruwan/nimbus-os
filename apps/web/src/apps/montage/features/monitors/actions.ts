/**
 * What a monitor's buttons and keys do. The Program monitor works on the
 * active sequence through the same commands as the Timeline; the Source
 * monitor moves around the item it shows and marks it (media in seconds,
 * sequences in their own frames).
 */
import * as seq from '../../shared/commands/sequence';
import {
  addMediaMarker,
  addSequenceMarker,
  createMarker,
  setInPoint,
  setMediaMarks,
  setOutPoint,
} from '../../shared/edit/markers';
import { switchCameraAt } from '../../shared/edit/multicam';
import { putSequence } from '../../shared/edit/sequence';
import { getSequence, getSource, sequenceDuration } from '../../shared/model/lookup';
import type { Id, Marker, Project } from '../../shared/model/types';
import { deckFor, playerFor, setDeckFrame, type Deck } from '../../shared/playback/player';
import { previewFrame, previewSequence, previewTime } from '../../shared/playback/preview';
import type { MonitorId, MontageState, MontageStore } from '../../shared/store/store';
import { secondsToFrames } from '../../shared/time';

/** The frames a deck spans; at least one, so there is always a frame to show. */
export function deckLength(deck: Deck): number {
  return Math.max(1, sequenceDuration(deck.sequence));
}

/** The monitor keys and View menu entries act on: Source when it has the focus, else Program. */
export function currentMonitor(state: MontageState): MonitorId {
  return state.focusedPanel === 'source' ? 'source' : 'program';
}

export function seek(store: MontageStore, monitor: MonitorId, frame: number): void {
  const deck = deckFor(store.getState(), monitor);
  if (!deck) return;
  // The Program playhead may sit on the frame after the end; the Source's stays on the item.
  const last = monitor === 'program' ? deckLength(deck) : deckLength(deck) - 1;
  setDeckFrame(store, monitor, Math.min(last, Math.max(0, frame)));
}

export function step(store: MontageStore, monitor: MonitorId, frames: number): void {
  const deck = deckFor(store.getState(), monitor);
  if (deck) seek(store, monitor, deck.frame + frames);
}

export function goToEnd(store: MontageStore, monitor: MonitorId, end: 'start' | 'end'): void {
  if (end === 'start') seek(store, monitor, 0);
  else seek(store, monitor, Infinity);
}

export function goToMark(store: MontageStore, monitor: MonitorId, which: 'in' | 'out'): void {
  if (monitor === 'program') {
    seq.goToMark(store, which);
    return;
  }
  const deck = deckFor(store.getState(), monitor);
  const frame = which === 'in' ? deck?.inPoint : deck?.outPoint;
  if (frame === null || frame === undefined) return;
  seek(store, monitor, which === 'out' ? frame - 1 : frame);
}

/** Commits new marks on the Source monitor's item: frames of its deck, null to clear. */
function markSource(
  store: MontageStore,
  label: string,
  marks: { inPoint?: number | null; outPoint?: number | null },
): void {
  const state = store.getState();
  const item = getSource(state.project, state.source.itemId);
  const deck = deckFor(state, 'source');
  if (!item || !deck) return;
  let next: Project = state.project;
  if (item.kind === 'media' && !item.info.still) {
    const seconds = (frame: number | null | undefined) =>
      frame === undefined || frame === null ? frame : previewTime(item, deck.sequence, frame);
    next = setMediaMarks(state.project, item.id, {
      ...(marks.inPoint === undefined ? {} : { inPoint: seconds(marks.inPoint) }),
      ...(marks.outPoint === undefined ? {} : { outPoint: seconds(marks.outPoint) }),
    });
  } else if (item.kind === 'sequence') {
    let marked = item;
    if (marks.inPoint !== undefined) marked = setInPoint(marked, marks.inPoint);
    if (marks.outPoint !== undefined) marked = setOutPoint(marked, marks.outPoint);
    next = putSequence(state.project, marked);
  }
  if (next !== state.project) state.commit(label, next);
}

export function markIn(store: MontageStore, monitor: MonitorId): void {
  if (monitor === 'program') {
    seq.markIn(store);
    return;
  }
  const deck = deckFor(store.getState(), monitor);
  if (deck) markSource(store, 'Mark In', { inPoint: deck.frame });
}

export function markOut(store: MontageStore, monitor: MonitorId): void {
  if (monitor === 'program') {
    seq.markOut(store);
    return;
  }
  const deck = deckFor(store.getState(), monitor);
  // As in sequences, the out point is after the frame showing.
  if (deck) markSource(store, 'Mark Out', { outPoint: deck.frame + 1 });
}

export function clearMarks(
  store: MontageStore,
  monitor: MonitorId,
  which: 'in' | 'out' | 'both',
): void {
  if (monitor === 'program') {
    seq.clearMarks(store, which);
    return;
  }
  const labels = { in: 'Clear In', out: 'Clear Out', both: 'Clear In and Out' };
  markSource(store, labels[which], {
    ...(which === 'out' ? {} : { inPoint: null }),
    ...(which === 'in' ? {} : { outPoint: null }),
  });
}

export function addMarker(store: MontageStore, monitor: MonitorId): void {
  if (monitor === 'program') {
    seq.addMarker(store);
    return;
  }
  const state = store.getState();
  const item = getSource(state.project, state.source.itemId);
  const deck = deckFor(state, monitor);
  if (!item || !deck) return;
  if (item.kind === 'media') {
    const time = previewTime(item, deck.sequence, deck.frame);
    if (item.markers.some((m) => Math.abs(m.time - time) < 1e-6)) return;
    state.commit('Add Marker', addMediaMarker(state.project, item.id, createMarker(time)));
  } else if (item.kind === 'sequence') {
    if (item.markers.some((m) => m.time === deck.frame)) return;
    state.commit(
      'Add Marker',
      putSequence(state.project, addSequenceMarker(item, createMarker(deck.frame))),
    );
  }
}

/** The markers a monitor's ruler shows, in frames of its deck. */
export function deckMarkers(
  project: Project,
  monitor: MonitorId,
  sourceId: Id | null,
  sequenceId: Id | null,
): Marker[] {
  if (monitor === 'program') return getSequence(project, sequenceId)?.markers ?? [];
  const item = getSource(project, sourceId);
  if (item?.kind === 'media') {
    const preview = previewSequence(project, item);
    return item.markers.map((m) => ({ ...m, time: previewFrame(item, preview, m.time) }));
  }
  return item?.kind === 'sequence' ? item.markers : [];
}

/** Play Around (Shift+K): a couple of seconds either side of the playhead, then back. */
export function playAround(store: MontageStore, monitor: MonitorId): void {
  const deck = deckFor(store.getState(), monitor);
  if (!deck) return;
  const roll = secondsToFrames(2, deck.sequence.rate);
  playerFor(store).play(monitor, {
    from: Math.max(0, deck.frame - roll),
    to: Math.min(deckLength(deck), deck.frame + roll),
    returnTo: deck.frame,
  });
}

/** Play In to Out (Ctrl+Shift+Space). */
export function playInToOut(store: MontageStore, monitor: MonitorId): void {
  const deck = deckFor(store.getState(), monitor);
  if (!deck) return;
  playerFor(store).play(monitor, {
    from: deck.inPoint ?? 0,
    to: deck.outPoint ?? deckLength(deck),
  });
}

/** The marked length in frames (all of it when unmarked), for the duration readout. */
export function markedLength(deck: Deck): number {
  const from = deck.inPoint ?? 0;
  const to = deck.outPoint ?? deckLength(deck);
  return Math.max(0, to - from);
}

/**
 * The Multi-Camera view's switch to `camera`: while the program plays it
 * cuts at the playhead, as Premiere records a switch; stopped, the clip
 * there changes angle.
 */
export function switchCamera(store: MontageStore, camera: number): void {
  const live = store.getState().playback?.monitor === 'program';
  seq.editSequence(store, 'Multi-Camera Switch', (c) =>
    switchCameraAt(c.state.project, c.sequence, c.view.playhead, camera, live),
  );
}
