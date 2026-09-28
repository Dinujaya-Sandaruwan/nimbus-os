/**
 * What the timeline's menus, keys and gestures do to the active sequence.
 * Each command reads the store, makes one edit and commits it with the
 * name Premiere gives it, so History reads the same.
 */
import {
  addClipMarker,
  addSequenceMarker,
  createMarker,
  markClip,
  removeSequenceMarkers,
  setInPoint,
  setOutPoint,
} from '../../shared/edit/markers';
import {
  copyClips,
  pasteAttributes,
  pasteClips,
  removeAttributes,
} from '../../shared/edit/clipboard';
import {
  addFrameHold,
  groupClips,
  insertFrameHold,
  linkClips,
  setClipLabel,
  toggleEnabled,
  ungroupClips,
  unlinkClips,
} from '../../shared/edit/clips';
import { moveClips } from '../../shared/edit/move';
import { nestClips } from '../../shared/edit/nest';
import { extract, lift } from '../../shared/edit/place';
import {
  extendEdit,
  nextEdit,
  previousEdit,
  rippleTrimToPlayhead,
  splitClipsAt,
  splitTracksAt,
} from '../../shared/edit/points';
import { closeGap, gapAt, rippleDelete } from '../../shared/edit/remove';
import { putSequence, removeClips } from '../../shared/edit/sequence';
import { sourceEdit } from '../../shared/edit/source';
import { addTracks, deleteTracks, emptyTracks } from '../../shared/edit/tracks';
import {
  allClips,
  clipAt,
  clipEnd,
  findClip,
  findTrack,
  getSequence,
  getSource,
  sequenceDuration,
  sourceTime,
} from '../../shared/model/lookup';
import type { LabelColor } from '../../shared/model/labels';
import type { Id, Sequence, TrackKind } from '../../shared/model/types';
import {
  sequenceView,
  type Montage,
  type MontageState,
  type MontageStore,
  type SequenceView,
} from '../../shared/store/store';
import { sourcePatchOf, targetedTracks } from '../../shared/store/targets';
import { secondsToFrames } from '../../shared/time';
import { fitZoom, zoomAround } from './geometry';
import { expandSelection } from './selection';

interface Active {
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
function apply(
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
function edit(store: MontageStore, label: string, run: (context: Active) => Sequence | null): void {
  const context = active(store);
  if (!context) return;
  const next = run(context);
  if (next) apply(store, label, next);
}

export function setPlayhead(store: MontageStore, frame: number): void {
  const context = active(store);
  if (!context) return;
  context.state.updateView(context.sequence.id, { playhead: Math.max(0, Math.round(frame)) });
}

/** Clips that are selected, including the rest of their links and groups. */
function selection(context: Active): Id[] {
  return context.state.selectedClips.filter((id) => findClip(context.sequence, id));
}

// Clearing and deleting

export function clearSelected(store: MontageStore): void {
  edit(store, 'Clear', (c) => removeClips(c.sequence, selection(c)));
  store.getState().set({ selectedClips: [] });
}

export function rippleDeleteSelected(store: MontageStore): void {
  edit(store, 'Ripple Delete', (c) => rippleDelete(c.sequence, selection(c)).sequence);
  store.getState().set({ selectedClips: [] });
}

// Edits at the playhead

/** Add Edit (Ctrl+K) cuts the targeted tracks, or the selected clips if any; `all` cuts every track. */
export function addEdit(store: MontageStore, all: boolean): void {
  edit(store, all ? 'Add Edit to All Tracks' : 'Add Edit', (c) => {
    const { playhead } = c.view;
    if (all) {
      const every = new Set(
        [...c.sequence.videoTracks, ...c.sequence.audioTracks].map((t) => t.id),
      );
      return splitTracksAt(c.sequence, playhead, every);
    }
    const selected = selection(c);
    if (selected.length) return splitClipsAt(c.sequence, playhead, selected);
    return splitTracksAt(c.sequence, playhead, targetedTracks(c.view, c.sequence));
  });
}

/** The sequence's in to out, with a missing mark at the start or end. */
function marked(sequence: Sequence): { from: number; to: number } | null {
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
  apply(store, which === 'lift' ? 'Lift' : 'Extract', { ...next, inPoint: null, outPoint: null });
  c.state.updateView(c.sequence.id, { playhead: range.from });
}

export function rippleTrimTo(store: MontageStore, which: 'previous' | 'next'): void {
  const c = active(store);
  if (!c) return;
  const targets = targetedTracks(c.view, c.sequence);
  const result = rippleTrimToPlayhead(c.sequence, c.view.playhead, targets, which);
  apply(
    store,
    which === 'previous' ? 'Ripple Trim Previous Edit' : 'Ripple Trim Next Edit',
    result.sequence,
  );
  c.state.updateView(c.sequence.id, { playhead: result.playhead });
}

export function extendSelectedEdit(store: MontageStore): void {
  edit(store, 'Extend Edit', (c) =>
    extendEdit(c.state.project, c.sequence, selection(c), c.view.playhead),
  );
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

// Marks and markers

export function markIn(store: MontageStore): void {
  edit(store, 'Mark In', (c) => setInPoint(c.sequence, c.view.playhead));
}

export function markOut(store: MontageStore): void {
  // The out point is after the frame showing, so marking it includes that frame.
  edit(store, 'Mark Out', (c) => setOutPoint(c.sequence, c.view.playhead + 1));
}

export function markSelection(store: MontageStore): void {
  edit(store, 'Mark Clip', (c) => {
    const refs = selection(c)
      .map((id) => findClip(c.sequence, id))
      .filter((ref) => ref !== null);
    if (refs.length) {
      const from = Math.min(...refs.map((r) => r.clip.start));
      const to = Math.max(...refs.map((r) => clipEnd(r.clip)));
      return { ...c.sequence, inPoint: from, outPoint: to };
    }
    return markClip(c.sequence, c.view.playhead, targetedTracks(c.view, c.sequence));
  });
}

export function clearMarks(store: MontageStore, which: 'in' | 'out' | 'both'): void {
  const labels = { in: 'Clear In', out: 'Clear Out', both: 'Clear In and Out' };
  edit(store, labels[which], (c) => ({
    ...c.sequence,
    inPoint: which === 'out' ? c.sequence.inPoint : null,
    outPoint: which === 'in' ? c.sequence.outPoint : null,
  }));
}

export function goToMark(store: MontageStore, which: 'in' | 'out'): void {
  const c = active(store);
  if (!c) return;
  const frame = which === 'in' ? c.sequence.inPoint : c.sequence.outPoint;
  if (frame !== null) setPlayhead(store, which === 'out' ? Math.max(0, frame - 1) : frame);
}

/** Add Marker (M): on the selected clip if one is under the playhead, else on the sequence. */
export function addMarker(store: MontageStore): void {
  const c = active(store);
  if (!c) return;
  const { playhead } = c.view;
  const clip = selection(c)
    .map((id) => findClip(c.sequence, id))
    .find((ref) => ref && ref.clip.start <= playhead && playhead < clipEnd(ref.clip));
  if (clip) {
    const time = sourceTime(clip.clip, c.sequence, playhead);
    apply(store, 'Add Marker', addClipMarker(c.sequence, clip.clip.id, createMarker(time)));
    return;
  }
  if (c.sequence.markers.some((m) => m.time === playhead)) return;
  apply(store, 'Add Marker', addSequenceMarker(c.sequence, createMarker(playhead)));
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

export function clearMarkerAtPlayhead(store: MontageStore): void {
  edit(store, 'Clear Marker', (c) => {
    const ids = new Set(
      c.sequence.markers.filter((m) => m.time === c.view.playhead).map((m) => m.id),
    );
    return removeSequenceMarkers(c.sequence, ids);
  });
}

export function clearAllMarkers(store: MontageStore): void {
  edit(store, 'Clear All Markers', (c) => removeSequenceMarkers(c.sequence, 'all'));
}

// Clipboard

export function copy(store: MontageStore): void {
  const c = active(store);
  if (!c) return;
  const board = copyClips(c.sequence, selection(c));
  if (board) c.state.set({ clipboard: board });
}

export function cut(store: MontageStore): void {
  copy(store);
  edit(store, 'Cut', (c) => removeClips(c.sequence, selection(c)));
  store.getState().set({ selectedClips: [] });
}

/** Paste targets: the lowest targeted video track and the top targeted audio track. */
function pasteTargets(c: Active) {
  const targets = targetedTracks(c.view, c.sequence);
  return {
    video: c.sequence.videoTracks.find((t) => targets.has(t.id))?.id ?? null,
    audio: c.sequence.audioTracks.find((t) => targets.has(t.id))?.id ?? null,
  };
}

export function paste(store: MontageStore, mode: 'overwrite' | 'insert'): void {
  const c = active(store);
  const board = c?.state.clipboard;
  if (!c || !board) return;
  const result = pasteClips(c.sequence, board, c.view.playhead, pasteTargets(c), mode);
  apply(store, mode === 'insert' ? 'Paste Insert' : 'Paste', result.sequence, {
    selectedClips: result.ids,
  });
  c.state.updateView(c.sequence.id, { playhead: result.end });
}

export function pasteSelectedAttributes(store: MontageStore): void {
  edit(store, 'Paste Attributes', (c) => {
    const from = c.state.clipboard?.clips[0]?.clip;
    if (!from) return null;
    const choice = { intrinsics: true, effects: true, speed: false };
    return pasteAttributes(c.sequence, from, selection(c), choice);
  });
}

export function removeSelectedAttributes(store: MontageStore): void {
  edit(store, 'Remove Attributes', (c) =>
    removeAttributes(c.state.project, c.sequence, selection(c)),
  );
}

// Selection

export function selectAll(store: MontageStore): void {
  const c = active(store);
  if (c) c.state.set({ selectedClips: allClips(c.sequence).map((r) => r.clip.id) });
}

export function deselectAll(store: MontageStore): void {
  store.getState().set({ selectedClips: [] });
}

/** Selects clips as a click does, adding links and groups. */
export function selectClips(store: MontageStore, ids: readonly Id[], linked = true): void {
  const c = active(store);
  if (!c) return;
  c.state.set({
    selectedClips: expandSelection(c.sequence, ids, linked && c.state.linkedSelection),
  });
}

// Clip changes

export function toggleSelectedEnabled(store: MontageStore): void {
  edit(store, 'Enable', (c) => toggleEnabled(c.sequence, selection(c)));
}

export function setLinked(store: MontageStore, link: boolean): void {
  edit(store, link ? 'Link' : 'Unlink', (c) =>
    link ? linkClips(c.sequence, selection(c)) : unlinkClips(c.sequence, selection(c)),
  );
}

export function setGrouped(store: MontageStore, group: boolean): void {
  edit(store, group ? 'Group' : 'Ungroup', (c) =>
    group ? groupClips(c.sequence, selection(c)) : ungroupClips(c.sequence, selection(c)),
  );
}

/** Whether the selection holds clips that are linked together (so Unlink applies). */
export function selectionLinked(store: MontageStore): boolean {
  const c = active(store);
  if (!c) return false;
  return selection(c).some((id) => findClip(c.sequence, id)?.clip.linkId);
}

/** The selected clip under the playhead, or the first selected clip. */
function clipForHold(c: Active) {
  const refs = selection(c)
    .map((id) => findClip(c.sequence, id))
    .filter((ref) => ref !== null);
  const { playhead } = c.view;
  return refs.find((r) => r.clip.start <= playhead && playhead < clipEnd(r.clip)) ?? null;
}

export function frameHold(store: MontageStore, insert: boolean): void {
  edit(store, insert ? 'Insert Frame Hold Segment' : 'Add Frame Hold', (c) => {
    const ref = clipForHold(c);
    if (!ref) return null;
    const { playhead } = c.view;
    // Two seconds, as Premiere's Insert Frame Hold Segment makes.
    const length = secondsToFrames(2, c.sequence.rate);
    return insert
      ? insertFrameHold(c.sequence, ref.clip.id, playhead, length)
      : addFrameHold(c.sequence, ref.clip.id, playhead);
  });
}

export function nestSelected(store: MontageStore): void {
  const c = active(store);
  if (!c) return;
  const result = nestClips(c.state.project, c.sequence, selection(c));
  if (!result) return;
  c.state.commit('Nest', result.project);
  c.state.set({ selectedClips: result.ids });
}

/** Nudge (Alt+Left/Right): moves the selected clips by frames, overwriting. */
export function nudge(store: MontageStore, frames: number): void {
  edit(store, 'Nudge', (c) => {
    const move = { frames, videoTracks: 0, audioTracks: 0 };
    return moveClips(c.sequence, selection(c), move).sequence;
  });
}

// Source monitor edits

/** Insert (,) and Overwrite (.): the Source monitor's marked part onto the patched tracks. */
export function editFromSource(store: MontageStore, mode: 'insert' | 'overwrite'): void {
  const c = active(store);
  if (!c) return;
  const item = getSource(c.state.project, c.state.source.itemId);
  if (!item || item.id === c.sequence.id) return;
  const patch = sourcePatchOf(c.view, c.sequence);
  const result = sourceEdit(c.state.project, c.sequence, item, patch, c.view.playhead, mode);
  if (!result) return;
  apply(store, mode === 'insert' ? 'Insert' : 'Overwrite', result.sequence, {
    selectedClips: result.ids,
  });
  c.state.updateView(c.sequence.id, { playhead: result.playhead });
}

// Tracks

export function addTrack(store: MontageStore, kind: TrackKind, index?: number): void {
  edit(
    store,
    kind === 'video' ? 'Add Video Track' : 'Add Audio Track',
    (c) => addTracks(c.sequence, kind, 1, index).sequence,
  );
}

export function deleteTrack(store: MontageStore, trackId: Id): void {
  edit(store, 'Delete Track', (c) => deleteTracks(c.sequence, new Set([trackId])));
}

export function deleteEmptyTracks(store: MontageStore): void {
  edit(store, 'Delete Empty Tracks', (c) => deleteTracks(c.sequence, emptyTracks(c.sequence)));
}

// Zoom

/** The timeline lanes' width in each window, for Zoom to Sequence. */
const laneWidths = new WeakMap<MontageStore, number>();

export function setLaneWidth(store: MontageStore, width: number): void {
  laneWidths.set(store, width);
}

export function zoom(store: MontageStore, factor: number): void {
  const c = active(store);
  if (!c) return;
  const width = laneWidths.get(store) ?? 800;
  // Zoom around the playhead when it's in view, like Premiere.
  const x = c.view.playhead * c.view.zoom - c.view.scroll;
  const anchor = x >= 0 && x <= width ? x : width / 2;
  c.state.updateView(c.sequence.id, zoomAround(c.view, factor, anchor));
}

export function zoomToSequence(store: MontageStore): void {
  const c = active(store);
  if (!c) return;
  const width = laneWidths.get(store) ?? 800;
  // An empty sequence still shows ten seconds.
  const frames = Math.max(sequenceDuration(c.sequence), secondsToFrames(10, c.sequence.rate));
  c.state.updateView(c.sequence.id, { zoom: fitZoom(frames, width), scroll: 0 });
}

/** The clip on a targeted track under the playhead, topmost first, e.g. for Match Frame. */
export function clipUnderPlayhead(store: MontageStore) {
  const c = active(store);
  if (!c) return null;
  const targets = targetedTracks(c.view, c.sequence);
  const tracks = [...[...c.sequence.videoTracks].reverse(), ...c.sequence.audioTracks];
  for (const track of tracks) {
    if (!targets.has(track.id)) continue;
    const clip = clipAt(track, c.view.playhead);
    if (clip) return clip;
  }
  return null;
}

/** Match Frame (F): shows the clip's source in the Source monitor at the same frame. */
export function matchFrame(store: MontageStore): void {
  const c = active(store);
  const clip = clipUnderPlayhead(store);
  if (!c || !clip) return;
  c.state.set({
    source: { itemId: clip.sourceId, time: sourceTime(clip, c.sequence, c.view.playhead) },
  });
}

export function labelSelected(store: MontageStore, label: LabelColor): void {
  edit(store, 'Label', (c) => setClipLabel(c.sequence, selection(c), label));
}

/** Ripple Delete on an empty stretch: closes the gap at `frame` on the track. */
export function closeGapAt(store: MontageStore, trackId: Id, frame: number): void {
  edit(store, 'Ripple Delete', (c) => closeGap(c.sequence, trackId, frame).sequence);
}

/** Whether `frame` on the track falls in a gap that Ripple Delete could close. */
export function hasGapAt(store: MontageStore, trackId: Id, frame: number): boolean {
  const c = active(store);
  const track = c && findTrack(c.sequence, trackId);
  return Boolean(track && !track.locked && gapAt(track, frame));
}
