/**
 * Audio waveforms: the loudest sample in each short slice of a file, per
 * channel, worked out once by decoding the whole track and then kept.
 */
import { AudioBufferSink } from 'mediabunny';

import { getInput } from './input';

/** Slices per second of audio. */
export const PEAKS_PER_SECOND = 100;

export interface Peaks {
  /** One array per channel, each value the loudest sample (0–1) in its slice. */
  channels: Float32Array[];
  /** Slices per second. */
  rate: number;
}

/** Makes empty peaks long enough for `duration` seconds. */
export function emptyPeaks(channels: number, duration: number, rate = PEAKS_PER_SECOND): Peaks {
  const length = Math.max(1, Math.ceil(duration * rate));
  return { channels: Array.from({ length: channels }, () => new Float32Array(length)), rate };
}

/** Adds decoded samples that start at `start` seconds to the peaks. */
export function addSamples(
  peaks: Peaks,
  data: readonly Float32Array[],
  start: number,
  sampleRate: number,
): void {
  const perSlice = sampleRate / peaks.rate;
  for (const [c, samples] of data.entries()) {
    const out = peaks.channels[c];
    if (!out) continue;
    const offset = start * sampleRate;
    for (let i = 0; i < samples.length; i++) {
      const slice = Math.floor((offset + i) / perSlice);
      if (slice < 0 || slice >= out.length) continue;
      const value = Math.abs(samples[i] ?? 0);
      if (value > (out[slice] ?? 0)) out[slice] = value;
    }
  }
}

const cache = new Map<string, Promise<Peaks | null>>();

async function compute(path: string): Promise<Peaks | null> {
  const input = await getInput(path);
  const track = await input.getPrimaryAudioTrack();
  if (!track || !(await track.canDecode())) return null;
  const channels = await track.getNumberOfChannels();
  const peaks = emptyPeaks(channels, await input.computeDuration());
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
    const data = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
      buffer.getChannelData(c),
    );
    addSamples(peaks, data, timestamp, buffer.sampleRate);
  }
  return peaks;
}

/** The waveform of the file at `path`; null if it has no audio. */
export function getPeaks(path: string): Promise<Peaks | null> {
  let peaks = cache.get(path);
  if (!peaks) {
    peaks = compute(path);
    cache.set(path, peaks);
    peaks.catch(() => cache.delete(path));
  }
  return peaks;
}

export function forgetPeaks(path: string): void {
  cache.delete(path);
}
