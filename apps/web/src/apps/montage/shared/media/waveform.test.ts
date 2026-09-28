import { describe, expect, it } from 'vitest';

import { addSamples, emptyPeaks } from './waveform';

describe('waveform peaks', () => {
  it('keeps the loudest sample of each slice, per channel', () => {
    // 10 slices per second at 100 Hz: 10 samples per slice.
    const peaks = emptyPeaks(2, 0.3, 10);
    const left = new Float32Array(20).fill(0.1);
    left[3] = -0.8;
    left[15] = 0.4;
    const right = new Float32Array(20).fill(0.2);
    addSamples(peaks, [left, right], 0.1, 100);
    expect([...(peaks.channels[0] ?? [])].map((v) => v.toFixed(1))).toEqual(['0.0', '0.8', '0.4']);
    expect([...(peaks.channels[1] ?? [])].map((v) => v.toFixed(1))).toEqual(['0.0', '0.2', '0.2']);
  });

  it('ignores samples past the end', () => {
    const peaks = emptyPeaks(1, 0.1, 10);
    addSamples(peaks, [new Float32Array(30).fill(0.5)], 0, 100);
    expect(peaks.channels[0]?.length).toBe(1);
  });
});
