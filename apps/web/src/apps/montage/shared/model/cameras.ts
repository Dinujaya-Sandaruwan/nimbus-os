/**
 * Multi-camera source sequences: each video track is one camera angle, in
 * sync, and a clip playing the sequence shows only the angle it's cut to.
 */
import type { Clip, Sequence, SourceItem } from './types';

/** How many angles a multi-camera sequence has; 0 for any other item. */
export function cameraCount(item: SourceItem | null | undefined): number {
  return item?.kind === 'sequence' && item.multiCamera ? item.videoTracks.length : 0;
}

/** The angle a clip shows (0 for Camera 1), or null if it doesn't play a multi-camera sequence. */
export function cameraOf(clip: Clip, item: SourceItem | null | undefined): number | null {
  const count = cameraCount(item);
  if (!count) return null;
  return Math.max(0, Math.min(count - 1, clip.camera ?? 0));
}

/** The sequence with only one angle's track showing; the others keep their place, output off. */
export function cameraView(sequence: Sequence, camera: number): Sequence {
  return {
    ...sequence,
    videoTracks: sequence.videoTracks.map((t, i) => (i === camera ? t : { ...t, output: false })),
  };
}
