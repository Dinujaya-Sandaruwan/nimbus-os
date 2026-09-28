/**
 * Audio Gain, as Premiere's dialog has it: set the clips' gain, adjust it
 * by an amount, or normalize them so their loudest peak reaches a level,
 * either each clip on its own or all together, keeping how they compare.
 */
import type { Peaks } from '../media/waveform';
import { findClip } from '../model/lookup';
import type { Id, Sequence } from '../model/types';
import { updateClips } from './sequence';

/** How far clip gain may go, in dB. */
export const GAIN_MIN = -96;
export const GAIN_MAX = 96;

export type GainChange =
  | { mode: 'set'; db: number }
  | { mode: 'adjust'; db: number }
  /** The loudest peak across all the clips reaches `db`; they all change alike. */
  | { mode: 'normalize-max'; db: number }
  /** Each clip's loudest peak reaches `db`. */
  | { mode: 'normalize-all'; db: number };

export const clampGain = (db: number) =>
  Math.round(Math.min(GAIN_MAX, Math.max(GAIN_MIN, db)) * 100) / 100;

/** The loudest sample in `from` to `to` seconds of the peaks, in dBFS; -Infinity when silent. */
export function peakDb(peaks: Peaks, from: number, to: number): number {
  let loudest = 0;
  const first = Math.max(0, Math.floor(Math.min(from, to) * peaks.rate));
  for (const channel of peaks.channels) {
    const last = Math.min(channel.length, Math.ceil(Math.max(from, to) * peaks.rate));
    for (let i = first; i < last; i++) loudest = Math.max(loudest, channel[i] ?? 0);
  }
  return loudest > 0 ? 20 * Math.log10(loudest) : -Infinity;
}

/**
 * Changes the clips' gain. `peaks` gives each clip's loudest source peak
 * in dBFS before gain, which normalizing needs; clips without one (or
 * silent ones) keep their gain when normalizing.
 */
export function changeGain(
  sequence: Sequence,
  ids: readonly Id[],
  change: GainChange,
  peaks: ReadonlyMap<Id, number> = new Map(),
): Sequence {
  // For Normalize Max Peak, the loudest clip as it plays now sets the step for all.
  let loudest = -Infinity;
  for (const id of ids) {
    const ref = findClip(sequence, id);
    const peak = peaks.get(id);
    if (ref && peak !== undefined) loudest = Math.max(loudest, peak + ref.clip.gain);
  }
  return updateClips(sequence, ids, (clip) => {
    const peak = peaks.get(clip.id) ?? -Infinity;
    let gain = clip.gain;
    if (change.mode === 'set') gain = change.db;
    else if (change.mode === 'adjust') gain = clip.gain + change.db;
    else if (change.mode === 'normalize-all' && Number.isFinite(peak)) gain = change.db - peak;
    else if (change.mode === 'normalize-max' && Number.isFinite(loudest))
      gain = clip.gain + change.db - loudest;
    gain = clampGain(gain);
    return gain === clip.gain ? clip : { ...clip, gain };
  });
}
