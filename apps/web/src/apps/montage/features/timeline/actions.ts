/**
 * What the timeline's menus, keys and gestures do to the active sequence.
 * Each command reads the store, makes one edit and commits it with the
 * name Premiere gives it, so History reads the same.
 */
import {
  active,
  commitSequence as apply,
  editSequence as edit,
  selectedClipIds as selection,
  type Active,
} from '../../shared/commands/sequence';
import { markClip, removeSequenceMarkers } from '../../shared/edit/markers';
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
  replaceClip,
  setClipLabel,
  toggleEnabled,
  ungroupClips,
  unlinkClips,
} from '../../shared/edit/clips';
import { moveClips } from '../../shared/edit/move';
import { cameraChoices, multiCameraClips, setCamera } from '../../shared/edit/multicam';
import { nestClips } from '../../shared/edit/nest';
import {
  extendEdit,
  rippleTrimToPlayhead,
  splitClipsAt,
  splitTracksAt,
} from '../../shared/edit/points';
import { closeGap, gapAt, rippleDelete } from '../../shared/edit/remove';
import { removeClips } from '../../shared/edit/sequence';
import { sourceSpan } from '../../shared/edit/source';
import { addTracks, deleteTracks, emptyTracks } from '../../shared/edit/tracks';
import {
  allClips,
  clipAt,
  clipEnd,
  expandSelection,
  findClip,
  findTrack,
  getSource,
  sequenceDuration,
  sourceStart,
  sourceTime,
} from '../../shared/model/lookup';
import type { LabelColor } from '../../shared/model/labels';
import { hasAudio, hasVideo } from '../../shared/model/sources';
import type { Id, SourceItem, TrackKind } from '../../shared/model/types';
import type { MontageStore } from '../../shared/store/store';
import { targetedTracks } from '../../shared/store/targets';
import { framesToSeconds, secondsToFrames } from '../../shared/time';
import { fitZoom, zoomAround } from './geometry';

// Clearing and deleting

export function clearSelected(store: MontageStore): void {
  edit(store, 'Clear', (c) => removeClips(c.sequence, selection(c)));
  store.getState().set({ selectedClips: [] });
}

const GAP_HELD =
  'Ripple Delete left a gap: a clip on a sync-locked track is in the way. Turn off Sync Lock on that track to close it.';

export function rippleDeleteSelected(store: MontageStore): void {
  const report = { held: false };
  edit(store, 'Ripple Delete', (c) => {
    const result = rippleDelete(c.sequence, selection(c));
    report.held = result.held;
    return result.sequence;
  });
  store
    .getState()
    .set({ selectedClips: [], ...(report.held ? { notice: { text: GAP_HELD } } : {}) });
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

// Marks and markers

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

/** How many angles the selected multi-camera clips offer, and the one they all show (null if not one). */
export function selectedCameras(store: MontageStore): { count: number; current: number | null } {
  const c = active(store);
  if (!c) return { count: 0, current: null };
  const clips = multiCameraClips(c.state.project, c.sequence, selection(c));
  const shown = new Set(clips.map((clip) => clip.camera ?? 0));
  const [current] = shown;
  return {
    count: cameraChoices(c.state.project, clips),
    current: shown.size === 1 && current !== undefined ? current : null,
  };
}

/** Clip › Multi-Camera › Camera N for the selected multi-camera clips. */
export function setSelectedCamera(store: MontageStore, camera: number): void {
  edit(store, 'Multi-Camera Switch', (c) =>
    setCamera(c.state.project, c.sequence, selection(c), camera),
  );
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

/**
 * Where Replace With Clip takes the new source from: the Source monitor's
 * item from its In point, the same with its current frame lined up with
 * the playhead (Match Frame), or the one item selected in the Project panel.
 */
export type ReplaceFrom = 'source' | 'match' | 'bin';

/** The item Replace With Clip would put in the selected clips, if it can. */
export function replacementFor(store: MontageStore, from: ReplaceFrom): SourceItem | null {
  const c = active(store);
  if (!c || selection(c).length === 0) return null;
  const { project, source, selectedItems } = c.state;
  const id =
    from === 'bin' ? (selectedItems.length === 1 ? selectedItems[0] : null) : source.itemId;
  const item = getSource(project, id);
  // A sequence can't play inside itself.
  return item && item.id !== c.sequence.id ? item : null;
}

export function replaceSelected(store: MontageStore, from: ReplaceFrom): void {
  const item = replacementFor(store, from);
  if (!item) return;
  edit(store, 'Replace With Clip', (c) => {
    const { sourceIn } = sourceSpan(c.state.project, item, c.sequence);
    let next = c.sequence;
    for (const id of selection(c)) {
      const ref = findClip(next, id);
      if (!ref || ref.track.locked) continue;
      // Video clips need a picture to show and audio clips a sound to play.
      if (!(ref.track.kind === 'video' ? hasVideo(item) : hasAudio(item))) continue;
      const lead = framesToSeconds(c.view.playhead - ref.clip.start, c.sequence.rate);
      const start =
        from === 'match'
          ? Math.max(sourceStart(item), c.state.source.time - lead * ref.clip.speed)
          : sourceIn;
      next = replaceClip(next, id, item, start);
    }
    return next === c.sequence ? null : next;
  });
}

/** Nudge (Alt+Left/Right): moves the selected clips by frames, overwriting. */
export function nudge(store: MontageStore, frames: number): void {
  edit(store, 'Nudge', (c) => {
    const move = { frames, videoTracks: 0, audioTracks: 0 };
    return moveClips(c.sequence, selection(c), move).sequence;
  });
}

// Source monitor edits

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
  const report = { held: false };
  edit(store, 'Ripple Delete', (c) => {
    const result = closeGap(c.sequence, trackId, frame);
    report.held = result.held;
    return result.sequence;
  });
  if (report.held) store.getState().set({ notice: { text: GAP_HELD } });
}

/** Whether `frame` on the track falls in a gap that Ripple Delete could close. */
export function hasGapAt(store: MontageStore, trackId: Id, frame: number): boolean {
  const c = active(store);
  const track = c && findTrack(c.sequence, trackId);
  return Boolean(track && !track.locked && gapAt(track, frame));
}
