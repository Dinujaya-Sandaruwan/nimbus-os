/**
 * Edits made at the playhead: Add Edit and the Razor, going to the
 * previous and next edit point, Ripple Trim Previous/Next Edit to
 * Playhead (Q and W) and Extend Edit (E).
 */
import { clipEnd, findClip, type ClipRef } from '../model/lookup';
import type { Id, Project, Sequence, Track } from '../model/types';
import { splitClip, splitTrackAt } from './cut';
import { extract } from './place';
import { idRemapper, mapTracks, withClips } from './sequence';
import { trimClips } from './trim';

/** Add Edit on tracks: cuts every clip crossing `at` on the given unlocked tracks. */
export function splitTracksAt(sequence: Sequence, at: number, trackIds: ReadonlySet<Id>): Sequence {
  const links = idRemapper();
  return mapTracks(sequence, (track) =>
    track.locked || !trackIds.has(track.id) ? track : splitTrackAt(track, at, sequence, links),
  );
}

/** The Razor, or Add Edit on selected clips: cuts these clips at `at`. */
export function splitClipsAt(sequence: Sequence, at: number, ids: readonly Id[]): Sequence {
  const wanted = new Set(ids);
  const links = idRemapper();
  return mapTracks(sequence, (track) => {
    if (track.locked) return track;
    const index = track.clips.findIndex((c) => wanted.has(c.id) && c.start < at && at < clipEnd(c));
    const clip = track.clips[index];
    const pieces = clip ? splitClip(clip, at, sequence, links) : null;
    if (!pieces) return track;
    return withClips(track, [
      ...track.clips.slice(0, index),
      ...pieces,
      ...track.clips.slice(index + 1),
    ]);
  });
}

/** Every clip start and end on the tracks, and the sequence's start. */
function editPoints(tracks: readonly Track[]): number[] {
  const points = new Set<number>([0]);
  for (const track of tracks)
    for (const clip of track.clips) {
      points.add(clip.start);
      points.add(clipEnd(clip));
    }
  return [...points].sort((a, b) => a - b);
}

function tracksIn(sequence: Sequence, trackIds: ReadonlySet<Id> | null): Track[] {
  const all = [...sequence.videoTracks, ...sequence.audioTracks];
  return trackIds ? all.filter((t) => trackIds.has(t.id)) : all;
}

/** The nearest edit before `frame` on the tracks (all of them if null). */
export function previousEdit(
  sequence: Sequence,
  frame: number,
  trackIds: ReadonlySet<Id> | null = null,
): number | null {
  return editPoints(tracksIn(sequence, trackIds)).findLast((p) => p < frame) ?? null;
}

/** The nearest edit after `frame` on the tracks (all of them if null). */
export function nextEdit(
  sequence: Sequence,
  frame: number,
  trackIds: ReadonlySet<Id> | null = null,
): number | null {
  return editPoints(tracksIn(sequence, trackIds)).find((p) => p > frame) ?? null;
}

/**
 * Q and W: takes out the stretch between the playhead and the previous
 * (or next) edit on the targeted tracks, closing it up. The playhead ends
 * on the cut.
 */
export function rippleTrimToPlayhead(
  sequence: Sequence,
  frame: number,
  trackIds: ReadonlySet<Id>,
  which: 'previous' | 'next',
): { sequence: Sequence; playhead: number } {
  const clipped = tracksIn(sequence, trackIds).filter((t) => !t.locked);
  const covered = new Set(
    clipped
      .filter((t) => t.clips.some((c) => c.start < frame && frame < clipEnd(c)))
      .map((t) => t.id),
  );
  if (!covered.size) return { sequence, playhead: frame };
  const edge =
    which === 'previous'
      ? previousEdit(sequence, frame, covered)
      : nextEdit(sequence, frame, covered);
  if (edge === null) return { sequence, playhead: frame };
  const [from, to] = which === 'previous' ? [edge, frame] : [frame, edge];
  return { sequence: extract(sequence, from, to, covered), playhead: from };
}

/**
 * Extend Edit: moves the nearer edge of each clip to `frame`, as far as
 * its neighbours and source allow.
 */
export function extendEdit(
  project: Project,
  sequence: Sequence,
  ids: readonly Id[],
  frame: number,
): Sequence {
  let next = sequence;
  for (const id of ids) {
    const ref: ClipRef | null = findClip(next, id);
    if (!ref) continue;
    const { clip } = ref;
    const toStart = Math.abs(frame - clip.start);
    const toEnd = Math.abs(frame - clipEnd(clip));
    next =
      toStart <= toEnd
        ? trimClips(project, next, [id], 'start', frame - clip.start).sequence
        : trimClips(project, next, [id], 'end', frame - clipEnd(clip)).sequence;
  }
  return next;
}
