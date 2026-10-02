import { describe, expect, it } from 'vitest';

import { integratedLoudness, LoudnessMeter } from './loudness';

const RATE = 48000;

function sine(seconds: number, amplitude: number, frequency = 997): Float32Array {
  const samples = new Float32Array(Math.round(seconds * RATE));
  for (let i = 0; i < samples.length; i++)
    samples[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / RATE);
  return samples;
}

/** Measures `channels`, fed in half-second buffers as a decoder would. */
function measure(channels: Float32Array[], seconds: number) {
  const meter = new LoudnessMeter(channels.length, RATE, seconds);
  const step = RATE / 2;
  for (let at = 0; at < (channels[0]?.length ?? 0); at += step)
    meter.add(
      channels.map((c) => c.subarray(at, at + step)),
      at / RATE,
    );
  return meter.finish();
}

describe('loudness', () => {
  it('reads a full-scale 1 kHz tone on one channel as -3 LUFS', () => {
    const power = measure([sine(5, 1)], 5);
    expect(integratedLoudness(power, 0, 5)).toBeCloseTo(-3.01, 1);
  });

  it('adds channels together and follows the level', () => {
    const tone = sine(5, 0.1);
    expect(integratedLoudness(measure([tone, tone], 5), 0, 5)).toBeCloseTo(-20, 1);
  });

  it('gates out silence', () => {
    const tone = sine(6, 0.1);
    tone.fill(0, 3 * RATE);
    const power = measure([tone], 6);
    // Blocks across the cut are partly tone and pass the gates: 28.5 blocks' worth of tone in 30.
    expect(integratedLoudness(power, 0, 6)).toBeCloseTo(-23.01 + 10 * Math.log10(28.5 / 30), 2);
    expect(integratedLoudness(power, 0, 3)).toBeCloseTo(-23.01, 1);
    expect(integratedLoudness(power, 3.5, 6)).toBe(-Infinity);
  });
});
