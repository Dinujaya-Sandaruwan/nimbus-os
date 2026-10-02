/**
 * Audio waveforms: the loudest sample in each short slice of a file, per
 * channel, worked out once by decoding the whole track and then kept. The
 * same pass measures the file's loudness, which Essential Sound reads.
 */
import { AudioBufferSink } from 'mediabunny';

import { getInput } from './input';
import { LoudnessMeter } from './loudness';

/** Slices per second of audio. */
export const PEAKS_PER_SECOND = 100;

export interface Peaks {
  /** One array per channel, each value the loudest sample (0–1) in its slice. */
  channels: Float32Array[];
  /** Slices per second. */
  rate: number;
  /** K-weighted power per 100 ms (see loudness.ts); null until measured. */
  loudness: Float32Array | null;
}

/** Makes empty peaks long enough for `duration` seconds. */
export function emptyPeaks(channels: number, duration: number, rate = PEAKS_PER_SECOND): Peaks {
  const length = Math.max(1, Math.ceil(duration * rate));
  return {
    channels: Array.from({ length: channels }, () => new Float32Array(length)),
    rate,
    loudness: null,
  };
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
  const duration = await input.computeDuration();
  const peaks = emptyPeaks(channels, duration);
  // Made at the first buffer, when the sample rate the decoder gives is known.
  let meter: LoudnessMeter | null = null;
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
    const data = Array.from({ length: buffer.numberOfChannels }, (_, c) =>
      buffer.getChannelData(c),
    );
    addSamples(peaks, data, timestamp, buffer.sampleRate);
    meter ??= new LoudnessMeter(channels, buffer.sampleRate, duration);
    meter.add(data, timestamp);
  }
  peaks.loudness = meter?.finish() ?? null;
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
