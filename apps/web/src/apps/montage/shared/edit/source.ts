/**
 * Three-point editing from the Source monitor: Insert (,) and Overwrite
 * (.) put the marked part of a source item on the patched tracks, at the
 * sequence's in point or the playhead.
 */
import { createClip, newId } from '../model/create';
import { sourceFrames, sourceStart } from '../model/lookup';
import { hasAudio, hasVideo, markedRange } from '../model/sources';
import type { Id, Project, Sequence, SourceItem } from '../model/types';
import { secondsToFrames } from '../time';
import { placeClips, type PlaceMode, type Placement } from './place';

/** Which track the source's video and audio go on; null leaves that part out. */
export interface SourcePatch {
  video: Id | null;
  audio: Id | null;
}

/** The marked part of a source in its own seconds, and its length in sequence frames. */
export function sourceSpan(
  project: Project,
  item: SourceItem,
  sequence: Sequence,
): { sourceIn: number; frames: number } {
  if (item.kind === 'media' && !item.info.still) {
    const { start, end } = markedRange(item);
    return { sourceIn: start, frames: Math.max(1, secondsToFrames(end - start, sequence.rate)) };
  }
  return { sourceIn: sourceStart(item), frames: sourceFrames(project, item, sequence) };
}

/**
 * Where and how long the edit is. With both sequence marks set they decide
 * the length; with only an out point the source is backtimed to end there.
 */
export function editRange(
  sequence: Sequence,
  playhead: number,
  frames: number,
): { start: number; duration: number } {
  const { inPoint, outPoint } = sequence;
  if (inPoint !== null && outPoint !== null && outPoint > inPoint)
    return { start: inPoint, duration: outPoint - inPoint };
  if (inPoint === null && outPoint !== null)
    return { start: Math.max(0, outPoint - frames), duration: Math.min(frames, outPoint) };
  return { start: inPoint ?? playhead, duration: frames };
}

/** The clips a source edit would place, linked video and audio. */
export function sourcePlacements(
  project: Project,
  sequence: Sequence,
  item: SourceItem,
  patch: SourcePatch,
  playhead: number,
): Placement[] {
  const span = sourceSpan(project, item, sequence);
  const { start, duration } = editRange(sequence, playhead, span.frames);
  const tracks = [
    ...(patch.video && hasVideo(item) ? [['video', patch.video] as const] : []),
    ...(patch.audio && hasAudio(item) ? [['audio', patch.audio] as const] : []),
  ];
  const locked = new Set(
    [...sequence.videoTracks, ...sequence.audioTracks].filter((t) => t.locked).map((t) => t.id),
  );
  const usable = tracks.filter(([, id]) => !locked.has(id));
  const linkId = usable.length > 1 ? newId() : null;
  return usable.map(([kind, trackId]) => ({
    trackId,
    clip: createClip(kind, item, sequence, { start, duration, sourceIn: span.sourceIn, linkId }),
  }));
}

/**
 * Insert or Overwrite from the Source monitor. The sequence's marks are
 * cleared and the playhead goes to the end of the new clips, ready for the
 * next edit.
 */
export function sourceEdit(
  project: Project,
  sequence: Sequence,
  item: SourceItem,
  patch: SourcePatch,
  playhead: number,
  mode: PlaceMode,
): { sequence: Sequence; playhead: number; ids: Id[] } | null {
  const placements = sourcePlacements(project, sequence, item, patch, playhead);
  const first = placements[0];
  if (!first) return null;
  const placed = placeClips(sequence, placements, mode);
  return {
    sequence: { ...placed, inPoint: null, outPoint: null },
    playhead: first.clip.start + first.clip.duration,
    ids: placements.map((p) => p.clip.id),
  };
}

