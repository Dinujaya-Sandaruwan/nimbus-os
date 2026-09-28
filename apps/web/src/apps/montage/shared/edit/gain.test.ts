import { describe, expect, it } from 'vitest';

import { emptyPeaks } from '../media/waveform';
import { changeGain, peakDb } from './gain';
import { fixture } from './testing';

function setup() {
  const { clip, build } = fixture();
  const a = clip('a', 0, 30, { kind: 'audio', gain: 2 });
  const b = clip('b', 30, 30, { kind: 'audio' });
  const sequence = build([], [[a, b]]);
  const gains = (s: typeof sequence) => s.audioTracks[0]!.clips.map((c) => c.gain);
  return { a, b, sequence, gains };
}

describe('audio gain', () => {
  it('sets and adjusts', () => {
    const { a, b, sequence, gains } = setup();
    expect(gains(changeGain(sequence, [a.id, b.id], { mode: 'set', db: -3 }))).toEqual([-3, -3]);
    expect(gains(changeGain(sequence, [a.id, b.id], { mode: 'adjust', db: 4 }))).toEqual([6, 4]);
    expect(gains(changeGain(sequence, [a.id], { mode: 'adjust', db: 200 }))).toEqual([96, 0]);
  });

  it('normalizes each clip to its own peak', () => {
    const { a, b, sequence, gains } = setup();
    const peaks = new Map([
      [a.id, -12],
      [b.id, -6],
    ]);
    const next = changeGain(sequence, [a.id, b.id], { mode: 'normalize-all', db: 0 }, peaks);
    expect(gains(next)).toEqual([12, 6]);
  });

  it('normalizes all clips together by the loudest as it plays', () => {
    const { a, b, sequence, gains } = setup();
    // a plays at -12 + 2 = -10, b at -6: b is loudest and needs +6, so both gain 6.
    const peaks = new Map([
      [a.id, -12],
      [b.id, -6],
    ]);
    const next = changeGain(sequence, [a.id, b.id], { mode: 'normalize-max', db: 0 }, peaks);
    expect(gains(next)).toEqual([8, 6]);
  });

  it('leaves silent or unknown clips alone when normalizing', () => {
    const { a, b, sequence, gains } = setup();
    const peaks = new Map([[a.id, -Infinity]]);
    expect(
      gains(changeGain(sequence, [a.id, b.id], { mode: 'normalize-all', db: 0 }, peaks)),
    ).toEqual([2, 0]);
  });

  it('finds the loudest peak in a stretch of source', () => {
    const peaks = emptyPeaks(2, 2, 10);
    peaks.channels[0]![3] = 0.25;
    peaks.channels[1]![15] = 0.5;
    expect(peakDb(peaks, 0, 1)).toBeCloseTo(-12.04, 2);
    expect(peakDb(peaks, 0, 2)).toBeCloseTo(-6.02, 2);
    expect(peakDb(peaks, 0.5, 1)).toBe(-Infinity);
  });
});
