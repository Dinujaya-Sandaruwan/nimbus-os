/** Which clips a click selects: linked video and audio and grouped clips go together. */
import { allClips, clipEnd } from '../../shared/model/lookup';
import type { Id, Sequence } from '../../shared/model/types';

/** `ids` plus their grouped clips, and their linked clips when linked selection is on. */
export function expandSelection(sequence: Sequence, ids: readonly Id[], linked: boolean): Id[] {
  const refs = allClips(sequence);
  const picked = new Set(ids);
  const links = new Set<Id>();
  const groups = new Set<Id>();
  for (const { clip } of refs) {
    if (!picked.has(clip.id)) continue;
    if (linked && clip.linkId) links.add(clip.linkId);
    if (clip.groupId) groups.add(clip.groupId);
  }
  return refs
    .filter(
      ({ clip }) =>
        picked.has(clip.id) ||
        (clip.linkId !== null && links.has(clip.linkId)) ||
        (clip.groupId !== null && groups.has(clip.groupId)),
    )
    .map(({ clip }) => clip.id);
}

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
