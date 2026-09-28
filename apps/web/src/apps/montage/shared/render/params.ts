/**
 * The value of an effect setting at a moment. Settings without keyframes
 * hold their value; animated ones interpolate between keyframes linearly,
 * along an eased Bezier curve, or hold until the next keyframe.
 */
import type { Clip, Effect, Keyframe, Param, ParamValue } from '../model/types';

/** How far along a CSS-style cubic-bezier(x1, 0, x2, 1) curve `t` (0–1) is. */
export function easeCurve(t: number, x1: number, x2: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Solve x(s) = t for the curve parameter s, then read y(s).
  const x = (s: number) => 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s;
  let low = 0;
  let high = 1;
  let s = t;
  for (let i = 0; i < 30; i++) {
    const value = x(s);
    if (Math.abs(value - t) < 1e-6) break;
    if (value < t) low = s;
    else high = s;
    s = (low + high) / 2;
  }
  return 3 * (1 - s) * s * s + s * s * s;
}

function mix(a: ParamValue, b: ParamValue, t: number): ParamValue {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length)
    return (a as readonly number[]).map((v, i) => v + (((b as readonly number[])[i] ?? v) - v) * t);
  // Booleans, strings and mismatched values can't blend, so they switch at the keyframe.
  return t < 1 ? a : b;
}

/** Progress between two keyframes, shaped by how the first one leaves and the second arrives. */
function progress(from: Keyframe, to: Keyframe, time: number): number {
  const t = (time - from.time) / Math.max(1e-9, to.time - from.time);
  const eased = from.interpolation === 'bezier' || to.interpolation === 'bezier';
  return eased ? easeCurve(t, from.easeOut, 1 - to.easeIn) : t;
}

/** A setting's value at `time`, in the clip's source seconds. */
export function paramAt(param: Param, time: number): ParamValue {
  const keys = param.keyframes;
  if (!keys?.length) return param.value;
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) return param.value;
  if (time <= first.time) return first.value;
  if (time >= last.time) return last.value;
  for (let i = 0; i < keys.length - 1; i++) {
    const from = keys[i];
    const to = keys[i + 1];
    if (!from || !to || time >= to.time) continue;
    if (from.interpolation === 'hold') return from.value;
    return mix(from.value, to.value, progress(from, to, time));
  }
  return last.value;
}

export function numberAt(effect: Effect | undefined, key: string, time: number, fallback: number) {
  const param = effect?.params[key];
  if (!param) return fallback;
  const value = paramAt(param, time);
  return typeof value === 'number' ? value : fallback;
}

export function pointAt(
  effect: Effect | undefined,
  key: string,
  time: number,
  fallback: readonly [number, number],
): readonly [number, number] {
  const param = effect?.params[key];
  if (!param) return fallback;
  const value = paramAt(param, time);
  return Array.isArray(value) && value.length >= 2
    ? [
        (value as readonly number[])[0] ?? fallback[0],
        (value as readonly number[])[1] ?? fallback[1],
      ]
    : fallback;
}

export function boolAt(effect: Effect | undefined, key: string, fallback: boolean): boolean {
  const value = effect?.params[key]?.value;
  return typeof value === 'boolean' ? value : fallback;
}

export function stringAt(effect: Effect | undefined, key: string, fallback: string): string {
  const value = effect?.params[key]?.value;
  return typeof value === 'string' ? value : fallback;
}

/** The clip's enabled effect of a type, such as its Motion. */
export function effectOf(clip: Clip, type: string): Effect | undefined {
  return clip.effects.find((e) => e.type === type && e.enabled);
}
