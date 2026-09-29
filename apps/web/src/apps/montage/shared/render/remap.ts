/**
 * Time Remapping: which moment of its source a clip shows once its Speed
 * is keyframed. Speed is read at the clip's own (unremapped) source time,
 * where every keyframe lives, and the frames it plays add up from the
 * clip's first frame, so ramps speed up and slow down smoothly.
 */
import { sourceTime } from '../model/lookup';
import type { Clip, Sequence } from '../model/types';
import { framesToSeconds } from '../time';
import { effectOf, numberAt } from './params';

/** Speed as a fraction, never below a standstill. */
function rate(clip: Clip, time: number): number {
  return Math.max(0, numberAt(effectOf(clip, 'time-remap'), 'speed', time, 100)) / 100;
}

/** Seconds into the clip's source its picture shows at sequence frame `frame`. */
export function pictureTime(clip: Clip, sequence: Sequence, frame: number): number {
  const time = sourceTime(clip, sequence, frame);
  const speed = effectOf(clip, 'time-remap')?.params.speed;
  if (!speed || (!speed.keyframes?.length && speed.value === 100)) return time;
  const start = sourceTime(clip, sequence, clip.start);
  const step = framesToSeconds(1, sequence.rate) * clip.speed;
  let played = 0;
  if (!speed.keyframes?.length) {
    played = Math.abs(time - start) * rate(clip, time);
  } else {
    // Each frame plays for as long as the Speed at it says.
    for (let f = clip.start; f < frame; f++)
      played += step * rate(clip, sourceTime(clip, sequence, f));
  }
  return clip.reversed ? start - played : start + played;
}
