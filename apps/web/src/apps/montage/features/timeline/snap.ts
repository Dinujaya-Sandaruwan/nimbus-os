/**
 * Snapping (S): edges being dragged jump to nearby clip edges, the
 * playhead, markers and the in and out points.
 */
import { clipEnd } from '../../shared/model/lookup';
import type { Id, Sequence } from '../../shared/model/types';

/** How near, in pixels, an edge has to come to snap. */
export const SNAP_PIXELS = 8;

/** Frames edges snap to, leaving out the clips being dragged. */
export function snapTargets(
  sequence: Sequence,
  playhead: number,
  exclude: ReadonlySet<Id>,
): number[] {
  const points = new Set<number>([0, playhead]);
  for (const track of [...sequence.videoTracks, ...sequence.audioTracks])
    for (const clip of track.clips) {
      if (exclude.has(clip.id)) continue;
      points.add(clip.start);
      points.add(clipEnd(clip));
    }
  for (const marker of sequence.markers) points.add(marker.time);
  if (sequence.inPoint !== null) points.add(sequence.inPoint);
  if (sequence.outPoint !== null) points.add(sequence.outPoint);
  return [...points].sort((a, b) => a - b);
}

/**
 * Adjusts a drag of `delta` frames so that one of `edges` lands on a
 * target within `threshold` frames, the nearest one winning. `at` is the
 * frame snapped to, for drawing the snap line.
 */
export function snapDelta(
  edges: readonly number[],
  delta: number,
  targets: readonly number[],
  threshold: number,
): { delta: number; at: number | null } {
  let best = { delta, at: null as number | null };
  // Ties go to the first edge and target, so a snap doesn't flicker between equals.
  let distance = threshold + 1e-9;
  for (const edge of edges)
    for (const target of targets) {
      const d = Math.abs(edge + delta - target);
      if (d < distance) {
        distance = d;
        best = { delta: target - edge, at: target };
      }
    }
  return best;
}
