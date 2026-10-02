/**
 * The rubber bands drawn across clips: a setting's value at each moment,
 * as a line. A video clip's shows Opacity, an audio clip's Volume. Volume's runs from silence at the bottom to +6 dB at the top,
 * with heights following the square root of the gain, like a fader, so
 * the usual range around 0 dB gets most of the room.
 */
import { paramAt } from '../../shared/render/params';
import { dbToGain, gainToDb } from '../../shared/playback/gain';
import { clipSourceSpan } from '../../shared/model/lookup';
import type { Clip, Keyframe, Param, Sequence } from '../../shared/model/types';
import { framesToSeconds } from '../../shared/time';

/** The loudest the band reaches, as in Premiere. */
export const BAND_MAX = 6;
/** The quietest; below it is silence. */
export const BAND_MIN = -96;

const SAME = 1e-6;
/** Pixels between points drawn along curved parts. */
const SAMPLE = 3;

export function clampBand(db: number): number {
  return Math.round(Math.min(BAND_MAX, Math.max(BAND_MIN, db)) * 10) / 10;
}

/** How high `db` sits on the band, 0 at the bottom to 1 at the top. */
export function bandFraction(db: number): number {
  return Math.min(1, Math.sqrt(dbToGain(db) / dbToGain(BAND_MAX)));
}

/** The level at `fraction` of the way up the band. */
export function bandDb(fraction: number): number {
  const f = Math.min(1, Math.max(0, fraction));
  return clampBand(Math.max(BAND_MIN, gainToDb(f * f * dbToGain(BAND_MAX))));
}

export function formatBand(db: number): string {
  if (db <= BAND_MIN) return '-∞ dB';
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

/** How a band maps a setting's values to heights and words. */
export interface BandScale {
  /** How high `value` sits on the band, 0 at the bottom to 1 at the top. */
  fraction: (value: number) => number;
  /** The value at `fraction` of the way up the band. */
  value: (fraction: number) => number;
  /** Keeps a value in the band's range, rounded as it's stored. */
  clamp: (value: number) => number;
  format: (value: number) => string;
}

export const VOLUME_SCALE: BandScale = {
  fraction: bandFraction,
  value: bandDb,
  clamp: clampBand,
  format: formatBand,
};

/** Opacity's band: straight from 0% at the bottom to 100% at the top. */
export const OPACITY_SCALE: BandScale = {
  fraction: (value) => Math.min(1, Math.max(0, value / 100)),
  value: (fraction) => Math.round(Math.min(1, Math.max(0, fraction)) * 1000) / 10,
  clamp: (value) => Math.round(Math.min(100, Math.max(0, value)) * 10) / 10,
  format: (value) => `${value.toFixed(1)}%`,
};

/** Maps between pixels along a clip and seconds of its source, both ways. */
export interface BandSpace {
  /** Source seconds at `x` pixels from the clip's left. */
  timeAt: (x: number) => number;
  /** Pixels from the clip's left of source second `time`. */
  xOf: (time: number) => number;
}

export function bandSpace(clip: Clip, sequence: Sequence, perFrame: number): BandSpace {
  const frame = framesToSeconds(1, sequence.rate) * clip.speed;
  // A reversed clip plays its source from the end; its first frame starts one frame in from there.
  const origin = clip.reversed
    ? clip.sourceIn + clipSourceSpan(clip, sequence) - frame
    : clip.sourceIn;
  const direction = clip.reversed ? -1 : 1;
  return {
    timeAt: (x) => origin + (direction * x * frame) / perFrame,
    xOf: (time) => (frame ? ((time - origin) * direction * perFrame) / frame : 0),
  };
}

/** The band's SVG path between `from` and `to` pixels, on a band `height` tall. */
export function bandPath(
  param: Param,
  space: BandSpace,
  from: number,
  to: number,
  height: number,
  scale: BandScale,
): string {
  const xs = new Set<number>();
  const keys = param.keyframes ?? [];
  if (keys.length > 1) {
    for (let x = from; x < to; x += SAMPLE) xs.add(x);
    for (const key of keys) {
      const x = space.xOf(key.time);
      // Hold keyframes step, so the line needs a point just before each one too.
      if (x > from && x < to) xs.add(x - 0.01).add(x);
    }
  }
  xs.add(from).add(to);
  const y = (x: number) => {
    const value = paramAt(param, space.timeAt(x));
    return height * (1 - scale.fraction(typeof value === 'number' ? value : 0));
  };
  return [...xs]
    .sort((a, b) => a - b)
    .map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y(x).toFixed(2)}`)
    .join('');
}

/**
 * The keyframes a drag of the band at `time` raises or lowers: the two
 * either side of it, or the nearer end one outside them.
 */
export function segmentKeys(param: Param, time: number): number[] {
  const keys = [...(param.keyframes ?? [])].sort((a, b) => a.time - b.time);
  const after = keys.findIndex((k) => k.time > time + SAME);
  if (after === -1) return keys.slice(-1).map((k) => k.time);
  if (after === 0) return [keys[0]?.time ?? time];
  return keys.slice(after - 1, after + 1).map((k) => k.time);
}

/** Moves the value up or down by `by`: the keyframes at `times`, or the whole still setting. */
export function raise(param: Param, times: readonly number[], by: number, scale: BandScale): Param {
  const shift = (value: Param['value']) =>
    scale.clamp((typeof value === 'number' ? value : 0) + by);
  if (!param.keyframes?.length) return { ...param, value: shift(param.value) };
  const hit = (k: Keyframe) => times.some((t) => Math.abs(t - k.time) < SAME);
  return {
    ...param,
    keyframes: param.keyframes.map((k) => (hit(k) ? { ...k, value: shift(k.value) } : k)),
  };
}

/**
 * Moves the keyframe at `time` to `to` seconds and `value`, kept between its
 * neighbours and inside `bounds` so the keyframes keep their order.
 */
export function moveKey(
  param: Param,
  time: number,
  to: number,
  value: number,
  bounds: readonly [number, number],
  scale: BandScale,
): { param: Param; time: number } {
  const keys = [...(param.keyframes ?? [])].sort((a, b) => a.time - b.time);
  const index = keys.findIndex((k) => Math.abs(k.time - time) < SAME);
  const key = keys[index];
  if (!key) return { param, time };
  const gap = 1e-3;
  const low = Math.max(bounds[0], (keys[index - 1]?.time ?? -Infinity) + gap);
  const high = Math.min(bounds[1], (keys[index + 1]?.time ?? Infinity) - gap);
  const at = low > high ? key.time : Math.min(high, Math.max(low, to));
  keys[index] = { ...key, time: at, value: scale.clamp(value) };
  return { param: { ...param, keyframes: keys }, time: at };
}
