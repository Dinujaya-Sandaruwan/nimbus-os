/**
 * Putting clips on tracks and taking stretches of time out: Overwrite and
 * Insert, Lift and Extract. Inserting and extracting ripple: they move
 * what comes after on the tracks involved and on every sync-locked track,
 * so the sequence stays in sync.
 */
import { clipEnd } from '../model/lookup';
import type { Clip, Id, Sequence, Track } from '../model/types';
import { clearRange, splitTrackAt } from './cut';
import { idRemapper, mapTracks, shiftFrom, withClips } from './sequence';

export interface Placement {
  trackId: Id;
  clip: Clip;
}

export type PlaceMode = 'overwrite' | 'insert';

/** The frames the placements cover, from the first start to the last end. */
function extent(placements: readonly Placement[]): { from: number; to: number } | null {
  if (!placements.length) return null;
  return {
    from: Math.min(...placements.map((p) => p.clip.start)),
    to: Math.max(...placements.map((p) => clipEnd(p.clip))),
  };
}

/**
 * Opens `length` empty frames at `at` on the given tracks and all
 * sync-locked ones, splitting clips across it and moving later clips on.
 */
export function insertSpace(
  sequence: Sequence,
  at: number,
  length: number,
  trackIds: ReadonlySet<Id>,
): Sequence {
  if (length <= 0) return sequence;
  const links = idRemapper();
  return mapTracks(sequence, (track) => {
    if (track.locked || !(track.syncLock || trackIds.has(track.id))) return track;
    return shiftFrom(splitTrackAt(track, at, sequence, links), at, length);
  });
}

/**
 * Puts clips on tracks. Overwrite replaces whatever they land on; Insert
 * first opens room for them, pushing later clips along.
 */
export function placeClips(
  sequence: Sequence,
  placements: readonly Placement[],
  mode: PlaceMode,
): Sequence {
  const span = extent(placements);
  if (!span) return sequence;
  const targets = new Set(placements.map((p) => p.trackId));
  let next =
    mode === 'insert' ? insertSpace(sequence, span.from, span.to - span.from, targets) : sequence;
  const links = idRemapper();
  next = mapTracks(next, (track) => {
    const mine = placements.filter((p) => p.trackId === track.id).map((p) => p.clip);
    if (!mine.length || track.locked) return track;
    let cleared: Track = track;
    for (const clip of mine) cleared = clearRange(cleared, clip.start, clipEnd(clip), next, links);
    return withClips(cleared, [...cleared.clips, ...mine]);
  });
  return next;
}

/** Lift: empties [from, to) on the given tracks, leaving a gap. */
export function lift(
  sequence: Sequence,
  from: number,
  to: number,
  trackIds: ReadonlySet<Id>,
): Sequence {
  const links = idRemapper();
  return mapTracks(sequence, (track) =>
    track.locked || !trackIds.has(track.id) ? track : clearRange(track, from, to, sequence, links),
  );
}

/**
 * Extract: takes [from, to) out of the given tracks and every sync-locked
 * track, closing the gap.
 */
export function extract(
  sequence: Sequence,
  from: number,
  to: number,
  trackIds: ReadonlySet<Id>,
): Sequence {
  if (to <= from) return sequence;
  const links = idRemapper();
  return mapTracks(sequence, (track) => {
    if (track.locked || !(track.syncLock || trackIds.has(track.id))) return track;
    return shiftFrom(clearRange(track, from, to, sequence, links), to, from - to);
  });
}
