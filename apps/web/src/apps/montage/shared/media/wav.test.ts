import { describe, expect, it } from 'vitest';

import { encodeWav } from './wav';

describe('encodeWav', () => {
  it('writes a PCM header and interleaved 16-bit samples', () => {
    const left = Float32Array.from([0, 1, -1]);
    const right = Float32Array.from([0.5, -0.5, 2]);
    const bytes = encodeWav([left, right], 48000);
    const view = new DataView(bytes.buffer);
    const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
    expect([text(0), text(8), text(12), text(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(48000);
    expect(view.getUint32(28, true)).toBe(48000 * 4);
    expect(view.getUint32(40, true)).toBe(12);
    const samples = Array.from({ length: 6 }, (_, i) => view.getInt16(44 + i * 2, true));
    // Left and right take turns; out-of-range values are clipped.
    expect(samples).toEqual([0, 16384, 32767, -16384, -32768, 32767]);
  });

  it('writes an empty file when nothing was recorded', () => {
    const bytes = encodeWav([], 44100);
    expect(bytes.length).toBe(44);
    expect(new DataView(bytes.buffer).getUint16(22, true)).toBe(1);
  });
});
