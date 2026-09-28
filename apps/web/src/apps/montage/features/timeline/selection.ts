/** Which clips track selection and the marquee pick. */
import { allClips, clipEnd } from '../../shared/model/lookup';
import type { Id, Sequence } from '../../shared/model/types';

/**
 * Track Select Forward (A) and Backward (Shift+A): every clip from (or up
 * to) `frame` on the track, or on all tracks when `trackId` is null.
 */
export function trackSelect(
  sequence: Sequence,
  frame: number,
  trackId: Id | null,
  direction: 'forward' | 'backward',
): Id[] {
  return allClips(sequence)
    .filter(({ track }) => trackId === null || track.id === trackId)
    .filter(({ clip }) => (direction === 'forward' ? clipEnd(clip) > frame : clip.start < frame))
    .map(({ clip }) => clip.id);
}

/** Clips whose frames and tracks a marquee covers. */
export function clipsInRange(
  sequence: Sequence,
  from: number,
  to: number,
  trackIds: ReadonlySet<Id>,
): Id[] {
  return allClips(sequence)
    .filter(({ track, clip }) => trackIds.has(track.id) && clip.start < to && clipEnd(clip) > from)
    .map(({ clip }) => clip.id);
}
