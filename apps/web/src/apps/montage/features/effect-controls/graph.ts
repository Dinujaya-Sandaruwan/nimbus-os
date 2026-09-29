/**
 * The value and velocity graphs that open under an animated setting in
 * Effect Controls: the setting's value sampled across the keyframe lane,
 * how fast it changes per second, the ranges both are drawn in, and where
 * Bezier keyframes' influence handles reach.
 */
import { sourceTime } from '../../shared/model/lookup';
import type { Clip, Keyframe, Param, Sequence } from '../../shared/model/types';
import { paramAt } from '../../shared/render/params';
import { framesToSeconds } from '../../shared/time';

/** A point on a graph: `at` across the lane (0 at the clip's start, 1 at its end). */
export interface Sample {
  at: number;
  value: number;
}

/** The source time at a fraction across the lane. */
export function timeAtFraction(clip: Clip, sequence: Sequence, at: number): number {
  return sourceTime(clip, sequence, clip.start + at * clip.duration);
}

/** The setting's value at `count + 1` evenly spaced points across the lane. */
export function valueSamples(
  param: Param,
  clip: Clip,
  sequence: Sequence,
  count: number,
): Sample[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const at = i / count;
    const value = paramAt(param, timeAtFraction(clip, sequence, at));
    return { at, value: typeof value === 'number' ? value : 0 };
  });
}

/** How fast the value changes, per second of the sequence, between each pair of samples. */
export function velocitySamples(samples: readonly Sample[], clip: Clip, sequence: Sequence) {
  const seconds = framesToSeconds(clip.duration, sequence.rate);
  const velocity: Sample[] = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (!a || !b || b.at === a.at) continue;
    velocity.push({
      at: (a.at + b.at) / 2,
      value: (b.value - a.value) / ((b.at - a.at) * seconds),
    });
  }
  return velocity;
}

/**
 * The range a graph shows: every value, with a tenth spare above and
 * below so the curve keeps off the edges; a flat one gets one either side.
 */
export function graphRange(values: readonly number[]): [min: number, max: number] {
  if (!values.length) return [-1, 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spare = max - min < 1e-9 ? 1 : (max - min) / 10;
  return [min - spare, max + spare];
}

/** A Bezier keyframe's handle on one side, reaching part of the way to its neighbour. */
export interface Handle {
  /** The keyframe's time, which names it. */
  time: number;
  side: 'in' | 'out';
  /** Where the handle's end is, in source seconds. */
  reach: number;
  value: number;
}

/**
 * The handles of Bezier keyframes that have a neighbour on that side.
 * Values ease flat into and out of a Bezier keyframe, so each handle
 * sits level with it.
 */
export function influenceHandles(keys: readonly Keyframe[]): Handle[] {
  const handles: Handle[] = [];
  keys.forEach((k, i) => {
    if (k.interpolation !== 'bezier' || typeof k.value !== 'number') return;
    const before = keys[i - 1];
    const after = keys[i + 1];
    if (before)
      handles.push({
        time: k.time,
        side: 'in',
        reach: k.time - k.easeIn * (k.time - before.time),
        value: k.value,
      });
    if (after)
      handles.push({
        time: k.time,
        side: 'out',
        reach: k.time + k.easeOut * (after.time - k.time),
        value: k.value,
      });
  });
  return handles;
}

/** The influence a handle dragged to source time `to` gives: how far towards the neighbour it reaches. */
export function influenceTo(keys: readonly Keyframe[], handle: Handle, to: number): number {
  const i = keys.findIndex((k) => k.time === handle.time);
  const neighbour = keys[handle.side === 'in' ? i - 1 : i + 1];
  if (i < 0 || !neighbour) return 0;
  const influence = (to - handle.time) / (neighbour.time - handle.time);
  return Math.round(influence * 10000) / 10000;
}
