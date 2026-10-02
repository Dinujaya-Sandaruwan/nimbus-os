/**
 * The keyframe lane beside Effect Controls' settings spans the clip. These
 * turn keyframe times (seconds of the clip's source) into sequence frames
 * and fractions of the lane, and back.
 */
import { clipSourceSpan } from '../../shared/model/lookup';
import type { Clip, Sequence } from '../../shared/model/types';
import { framesToSeconds } from '../../shared/time';

/** Source seconds per sequence frame of the clip, negative when it plays backwards. */
export function secondsPerFrame(clip: Clip, sequence: Sequence): number {
  const step = framesToSeconds(1, sequence.rate) * clip.speed;
  return clip.reversed ? -step : step;
}

/** The sequence frame (fractional) where the clip shows source time `time`. */
export function frameOfTime(clip: Clip, sequence: Sequence, time: number): number {
  const step = framesToSeconds(1, sequence.rate) * clip.speed;
  const local = clip.reversed
    ? clip.sourceIn + clipSourceSpan(clip, sequence) - step - time
    : time - clip.sourceIn;
  return clip.start + local / step;
}

/** Where a sequence frame falls across the lane, 0 at the clip's start and 1 at its end. */
export function laneFraction(clip: Clip, frame: number): number {
  return (frame - clip.start) / Math.max(1, clip.duration);
}

/** The frame at a fraction across the lane, kept on the clip. */
export function frameAtFraction(clip: Clip, fraction: number): number {
  const frame = Math.round(clip.start + fraction * clip.duration);
  return Math.min(clip.start + clip.duration - 1, Math.max(clip.start, frame));
}
