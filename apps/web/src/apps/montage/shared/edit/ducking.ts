/**
 * Essential Sound's ducking: music lowered with Volume keyframes wherever
 * dialogue (or the other kinds chosen) can be heard over it, fading down
 * before and back up after.
 */
import { clipSourceSpan, sourceTime } from '../model/lookup';
import type { Clip, Keyframe, Param, Sequence, SoundType } from '../model/types';
import { paramAt } from '../render/params';
import { framesToSeconds } from '../time';

export interface Ducking {
  /** The kinds of audio music ducks under. */
  against: readonly SoundType[];
  /** 0–10; higher ducks under quieter sound. */
  sensitivity: number;
  /** How far the music drops, in dB (negative). */
  amount: number;
  /** Fade into and out of each dip, in seconds. */
  fade: number;
}

export const DEFAULT_DUCKING: Ducking = {
  against: ['dialogue'],
  sensitivity: 6,
  amount: -18,
  fade: 0.8,
};

/** A clip's source loudness at `time` seconds, in LUFS before gain, over a short window. */
export type LevelAt = (clip: Clip, time: number) => number;

/** How often the other clips are listened to for sound, in seconds. */
const STEP = 0.1;

/** The loudness above which a clip counts as sounding, at `sensitivity`. */
export function duckThreshold(sensitivity: number): number {
  return -20 - 4 * Math.min(10, Math.max(0, sensitivity));
}

/**
 * The stretches of the sequence, in seconds, where clips of the `against`
 * kinds sound (gain included); gaps too short to fade out and back in are
 * closed.
 */
export function soundingRegions(
  sequence: Sequence,
  ducking: Ducking,
  levelAt: LevelAt,
): [number, number][] {
  const threshold = duckThreshold(ducking.sensitivity);
  const hits: [number, number][] = [];
  for (const track of sequence.audioTracks) {
    if (!track.output) continue;
    for (const clip of track.clips) {
      if (!clip.enabled || !clip.soundType || !ducking.against.includes(clip.soundType)) continue;
      const start = framesToSeconds(clip.start, sequence.rate);
      const end = framesToSeconds(clip.start + clip.duration, sequence.rate);
      for (let t = start; t < end; t += STEP) {
        const frame = clip.start + ((t - start) / (end - start)) * clip.duration;
        if (levelAt(clip, sourceTime(clip, sequence, frame)) + clip.gain > threshold)
          hits.push([t, Math.min(end, t + STEP)]);
      }
    }
  }
  hits.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [from, to] of hits) {
    const last = merged[merged.length - 1];
    if (last && from - last[1] < 2 * ducking.fade) last[1] = Math.max(last[1], to);
    else merged.push([from, to]);
  }
  return merged;
}

const key = (time: number, value: number): Keyframe => ({
  time,
  value,
  interpolation: 'linear',
  easeIn: 0,
  easeOut: 0,
});

/**
 * The Volume level a music clip gets to duck under `regions` (sequence
 * seconds): its current level, dipping by the amount in each region with
 * fades either side. Replaces any keyframes it had.
 */
export function duckedLevel(
  clip: Clip,
  sequence: Sequence,
  level: Param,
  regions: readonly (readonly [number, number])[],
  ducking: Ducking,
): Param {
  const base = paramAt(level, clip.sourceIn);
  const full = typeof base === 'number' ? base : 0;
  const low = Math.max(-96, full + Math.min(0, ducking.amount));
  const start = framesToSeconds(clip.start, sequence.rate);
  const end = framesToSeconds(clip.start + clip.duration, sequence.rate);
  // Sequence seconds to the clip's source seconds, which keyframes are kept in.
  const perSecond = clipSourceSpan(clip, sequence) / Math.max(1e-9, end - start);
  const source = (t: number) =>
    clip.reversed
      ? clip.sourceIn + clipSourceSpan(clip, sequence) - (t - start) * perSecond
      : clip.sourceIn + (t - start) * perSecond;
  const points: [number, number][] = [];
  for (const [from, to] of regions) {
    if (to + ducking.fade <= start || from - ducking.fade >= end) continue;
    // The dip's shape: down the fade, held low, back up the fade.
    const at = (t: number) => {
      if (t <= from - ducking.fade || t >= to + ducking.fade) return full;
      if (t < from) return full + ((low - full) * (t - from + ducking.fade)) / ducking.fade;
      if (t > to) return low + ((full - low) * (t - to)) / ducking.fade;
      return low;
    };
    // Its corners that fall in the clip, and the clip's edges where they cut into the dip.
    const within = (t: number) => t > from - ducking.fade && t < to + ducking.fade;
    const times = [from - ducking.fade, from, to, to + ducking.fade].filter(
      (t) => t >= start && t <= end,
    );
    for (const t of [...times, ...[start, end].filter(within)]) points.push([t, at(t)]);
  }
  if (!points.length) return { value: full, keyframes: null };
  const keys = points
    .map(([t, value]) => key(source(t), Math.round(value * 10) / 10))
    .sort((a, b) => a.time - b.time)
    .filter((k, i, all) => i === 0 || k.time - (all[i - 1]?.time ?? -Infinity) > 1e-4);
  return { value: full, keyframes: keys };
}
