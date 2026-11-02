import { describe, expect, it } from 'vitest';

import { hann, sweepDepth } from './time';

describe('pitch shifter sweep', () => {
  it('sweeps a window deep enough for the shift', () => {
    expect(sweepDepth(12)).toEqual({ depth: expect.closeTo(0.1, 6) as number, up: true });
    expect(sweepDepth(-12)).toEqual({ depth: expect.closeTo(0.05, 6) as number, up: false });
    expect(sweepDepth(0).depth).toBe(0);
  });

  it('crossfades two lines half a window apart to a steady level', () => {
    const window = hann(100);
    for (let i = 0; i < 50; i++) {
      expect((window[i] ?? 0) + (window[i + 50] ?? 0)).toBeCloseTo(1, 6);
    }
  });
});
