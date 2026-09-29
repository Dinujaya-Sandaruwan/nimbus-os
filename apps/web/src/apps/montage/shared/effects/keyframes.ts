/**
 * Changing an effect setting, animated or not. Keyframe times are seconds
 * of the clip's source; two keyframes closer than a microsecond are the
 * same keyframe.
 */
import type { Interpolation, Keyframe, Param, ParamValue } from '../model/types';
import { paramAt } from '../render/params';

const SAME = 1e-6;

function sorted(keys: Keyframe[]): Keyframe[] {
  return [...keys].sort((a, b) => a.time - b.time);
}

function keyframe(time: number, value: ParamValue, like?: Keyframe): Keyframe {
  return {
    time,
    value,
    interpolation: like?.interpolation ?? 'linear',
    easeIn: like?.easeIn ?? 0,
    easeOut: like?.easeOut ?? 0,
  };
}

export function isAnimated(param: Param): boolean {
  return param.keyframes !== null;
}

export function keyframeAt(param: Param, time: number): Keyframe | null {
  return param.keyframes?.find((k) => Math.abs(k.time - time) < SAME) ?? null;
}

/**
 * Sets a setting at `time`. An animated one gets a keyframe there (or has
 * the one there changed); a still one simply takes the value.
 */
export function setValue(param: Param, value: ParamValue, time: number): Param {
  if (!param.keyframes) return { ...param, value };
  const at = keyframeAt(param, time);
  const others = param.keyframes.filter((k) => k !== at);
  return { ...param, keyframes: sorted([...others, keyframe(time, value, at ?? undefined)]) };
}

/** The stopwatch: animating starts with one keyframe of the current value; stopping keeps the value at `time`. */
export function toggleAnimation(param: Param, time: number): Param {
  if (param.keyframes) return { value: paramAt(param, time), keyframes: null };
  return { ...param, keyframes: [keyframe(time, param.value)] };
}

/** Adds a keyframe of the value at `time`, or removes the one already there. */
export function toggleKeyframe(param: Param, time: number): Param {
  const at = keyframeAt(param, time);
  if (at) return removeKeyframes(param, [at.time]);
  const keys = param.keyframes ?? [];
  return { ...param, keyframes: sorted([...keys, keyframe(time, paramAt(param, time))]) };
}

/** Removes keyframes; taking away the last one leaves the setting still at that value. */
export function removeKeyframes(param: Param, times: readonly number[]): Param {
  if (!param.keyframes) return param;
  const gone = (k: Keyframe) => times.some((t) => Math.abs(t - k.time) < SAME);
  const kept = param.keyframes.filter((k) => !gone(k));
  if (kept.length) return { ...param, keyframes: kept };
  const last = param.keyframes[param.keyframes.length - 1];
  return { value: last?.value ?? param.value, keyframes: [] };
}

/** Moves keyframes by `by` seconds; a moved one replaces any it lands on. */
export function moveKeyframes(param: Param, times: readonly number[], by: number): Param {
  if (!param.keyframes || by === 0) return param;
  const moving = (k: Keyframe) => times.some((t) => Math.abs(t - k.time) < SAME);
  const moved = param.keyframes.filter(moving).map((k) => ({ ...k, time: k.time + by }));
  const stay = param.keyframes.filter(
    (k) => !moving(k) && !moved.some((m) => Math.abs(m.time - k.time) < SAME),
  );
  return { ...param, keyframes: sorted([...stay, ...moved]) };
}

export type KeyframeShape = Interpolation | 'ease-in' | 'ease-out' | 'auto-bezier';

/** Premiere's keyframe menu: Linear, Bezier, Hold, Ease In and Ease Out. */
export function shapeKeyframes(
  param: Param,
  times: readonly number[],
  shape: KeyframeShape,
): Param {
  if (!param.keyframes) return param;
  const hit = (k: Keyframe) => times.some((t) => Math.abs(t - k.time) < SAME);
  return {
    ...param,
    keyframes: param.keyframes.map((k): Keyframe => {
      if (!hit(k)) return k;
      switch (shape) {
        case 'ease-in':
          return { ...k, interpolation: 'bezier', easeIn: 0.33 };
        case 'ease-out':
          return { ...k, interpolation: 'bezier', easeOut: 0.33 };
        case 'auto-bezier':
          return { ...k, interpolation: 'bezier', easeIn: 0.33, easeOut: 0.33 };
        default:
          return { ...k, interpolation: shape };
      }
    }),
  };
}

/** The least influence a Bezier handle keeps, so it stays there to drag. */
const MIN_INFLUENCE = 0.01;

/**
 * Sets how far a keyframe's Bezier handle reaches towards its neighbour
 * on one side (0 to 1 of the way), making the keyframe Bezier.
 */
export function setInfluence(
  param: Param,
  time: number,
  side: 'in' | 'out',
  influence: number,
): Param {
  if (!param.keyframes) return param;
  const amount = Math.min(1, Math.max(MIN_INFLUENCE, influence));
  return {
    ...param,
    keyframes: param.keyframes.map((k): Keyframe => {
      if (Math.abs(k.time - time) >= SAME) return k;
      const eased = side === 'in' ? { easeIn: amount } : { easeOut: amount };
      return { ...k, interpolation: 'bezier', ...eased };
    }),
  };
}

/** The nearest keyframe time before or after `time`, for the Go to Keyframe buttons. */
export function adjacentKeyframe(param: Param, time: number, direction: 1 | -1): number | null {
  const keys = param.keyframes ?? [];
  if (direction > 0) return keys.find((k) => k.time > time + SAME)?.time ?? null;
  return [...keys].reverse().find((k) => k.time < time - SAME)?.time ?? null;
}
