import { describe, expect, it } from 'vitest';

import { difference, findCuts, signature } from './scenes';

/** A picture of `count` pixels all of one colour. */
function flat(rgb: [number, number, number], count = 16): Uint8ClampedArray {
  return new Uint8ClampedArray(Array.from({ length: count }, () => [...rgb, 255]).flat());
}

describe('scene detection', () => {
  it('sums a frame up as histograms that each add to one', () => {
    const bins = signature(flat([255, 0, 128]));
    expect(bins.reduce((a, b) => a + b, 0)).toBeCloseTo(3);
    expect(bins[15]).toBe(1);
    expect(bins[16]).toBe(1);
    // 128 sits between two bins, so it shares itself between them.
    expect(bins[32 + 7]).toBeCloseTo(0.5);
    expect(bins[32 + 8]).toBeCloseTo(0.5);
  });

  it('does not take a flat colour fading across a bin edge for a change of picture', () => {
    // 15 and 16 fall in different hard bins, 13 and 18 too.
    const near = difference(signature(flat([15, 40, 20])), signature(flat([16, 40, 20])));
    expect(near).toBeLessThan(0.03);
    const fade = difference(signature(flat([13, 40, 30])), signature(flat([18, 40, 38])));
    expect(fade).toBeLessThan(0.3);
  });

  it('still sees a hard cut between two flat colours', () => {
    const cut = difference(signature(flat([79, 40, 21])), signature(flat([20, 39, 3])));
    expect(cut).toBeGreaterThan(0.3);
  });

  it('tells how much colour changed between frames', () => {
    const red = signature(flat([255, 0, 0]));
    const blue = signature(flat([0, 0, 255]));
    expect(difference(red, red)).toBe(0);
    // Green stays at 0; red and blue both move.
    expect(difference(red, blue)).toBeCloseTo(2 / 3);
  });

  it('cuts where the change far outstrips the frames before', () => {
    const steady = (from: number, count: number, change = 0.02) =>
      Array.from({ length: count }, (_, i) => ({ time: from + i / 10, change }));
    const frames = [...steady(0.1, 20), { time: 2.1, change: 0.7 }, ...steady(2.2, 20)];
    expect(findCuts(frames)).toEqual([2.1]);
  });

  it('ignores busy motion and flashes that come right after a cut', () => {
    const busy = Array.from({ length: 20 }, (_, i) => ({ time: i / 10, change: 0.35 }));
    expect(findCuts(busy)).toEqual([]);
    const flash = [
      ...Array.from({ length: 10 }, (_, i) => ({ time: i / 10, change: 0.01 })),
      { time: 1, change: 0.8 },
      { time: 1.1, change: 0.8 },
    ];
    expect(findCuts(flash)).toEqual([1]);
  });
});
