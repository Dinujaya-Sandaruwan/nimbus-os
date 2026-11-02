/**
 * Dropping Project panel items on the timeline: each item goes in after
 * the one before, its video on the track dropped on (or the matching
 * video track) and its audio on the matching audio track.
 */
import type { PlaceMode } from '../../shared/edit/place';
import { placeClips } from '../../shared/edit/place';
import { sourcePlacements, type SourcePatch } from '../../shared/edit/source';
import type { Id, Project, Sequence, SourceItem, TrackKind } from '../../shared/model/types';

/** The tracks an item dropped on track `index` of `kind` goes to. */
export function dropPatch(sequence: Sequence, kind: TrackKind, index: number): SourcePatch {
  const pick = (list: Sequence['videoTracks']) =>
    list[Math.min(index, list.length - 1)]?.id ?? null;
  const own = kind === 'video' ? sequence.videoTracks : sequence.audioTracks;
  const other = kind === 'video' ? sequence.audioTracks : sequence.videoTracks;
  const dropped = own[index]?.id ?? null;
  return kind === 'video'
    ? { video: dropped, audio: pick(other) }
    : { video: pick(other), audio: dropped };
}

/** Leaves out the audio (or video) track when only the other part was dragged. */
export function keepOnly(patch: SourcePatch, only: TrackKind | null): SourcePatch {
  if (only === 'video') return { ...patch, audio: null };
  if (only === 'audio') return { ...patch, video: null };
  return patch;
}

export interface DropResult {
  sequence: Sequence;
  ids: Id[];
  /** Where the last item ends. */
  end: number;
}

/** Places `items` from `frame`, one after another, on the patched tracks. */
export function dropItems(
  project: Project,
  sequence: Sequence,
  items: readonly SourceItem[],
  frame: number,
  patch: SourcePatch,
  mode: PlaceMode,
): DropResult {
  // The drop point decides where clips go, not the sequence's marks.
  const unmarked = { ...sequence, inPoint: null, outPoint: null };
  let next = sequence;
  let at = frame;
  const ids: Id[] = [];
  for (const item of items) {
    if (item.id === sequence.id) continue;
    const placements = sourcePlacements(project, unmarked, item, patch, at);
    const first = placements[0];
    if (!first) continue;
    next = placeClips(next, placements, mode);
    ids.push(...placements.map((p) => p.clip.id));
    at = first.clip.start + first.clip.duration;
  }
  return { sequence: next, ids, end: at };
}
