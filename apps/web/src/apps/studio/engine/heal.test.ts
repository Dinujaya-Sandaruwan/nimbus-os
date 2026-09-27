import { describe, expect, it } from 'vitest';

import { healWithSource, inpaint, pullPush, spotHeal } from './heal';
import { ellipseMask, rectMask } from './mask';
import { createPixels, fillPixels, type Pixels } from './pixels';

function redAt(pixels: Pixels, x: number, y: number): number {
  return pixels.data[(y * pixels.width + x) * 4] ?? 0;
}

/** A horizontal ramp from black on the left to white on the right. */
function ramp(width: number, height: number): Pixels {
  const pixels = createPixels(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = Math.round((x / (width - 1)) * 255);
      pixels.data.set([v, v, v, 255], (y * width + x) * 4);
    }
  }
  return pixels;
}

describe('pull-push', () => {
  it('fills unknown values between known ones', () => {
    const values = Float32Array.from([0, 0, 0, 0, 100]);
    const weights = Float32Array.from([1, 0, 0, 0, 1]);
    pullPush(values, weights, 5, 1, 1);
    expect(values[0]).toBe(0);
    expect(values[4]).toBe(100);
    expect(values[2]).toBeGreaterThan(10);
    expect(values[2]).toBeLessThan(90);
    expect(values[1]).toBeLessThan(values[3] ?? 0);
  });
});

describe('inpaint', () => {
  it('fills a hole in flat colour with that colour', () => {
    const pixels = fillPixels(createPixels(20, 20), 30, 90, 150);
    pixels.data.fill(255, (10 * 20 + 10) * 4, (10 * 20 + 12) * 4);
    const out = inpaint(pixels, rectMask(20, 20, { x: 8, y: 8, width: 6, height: 6 }));
    expect(Array.from(out.data.subarray((10 * 20 + 10) * 4, (10 * 20 + 10) * 4 + 4))).toEqual([
      30, 90, 150, 255,
    ]);
  });

  it('continues a gradient across the hole', () => {
    const pixels = ramp(40, 10);
    const hole = rectMask(40, 10, { x: 15, y: 0, width: 10, height: 10 });
    pixels.data.fill(0, 0, 0);
    const out = inpaint(pixels, hole);
    expect(redAt(out, 20, 5)).toBeGreaterThan(redAt(out, 14, 5) - 5);
    expect(redAt(out, 20, 5)).toBeLessThan(redAt(out, 26, 5) + 5);
  });
});

describe('healing', () => {
  it('keeps the source texture but takes the target brightness', () => {
    // Target is flat grey; the source is darker, with a stripe inside the mask.
    const target = fillPixels(createPixels(20, 20), 150, 150, 150);
    const source = fillPixels(createPixels(20, 20), 60, 60, 60);
    for (let y = 5; y < 15; y++) source.data.set([90, 90, 90], (y * 20 + 10) * 4);
    const out = healWithSource(
      target,
      source,
      rectMask(20, 20, { x: 5, y: 5, width: 10, height: 10 }),
    );
    expect(redAt(out, 7, 10)).toBe(150);
    expect(redAt(out, 10, 10)).toBe(180);
    expect(redAt(out, 0, 0)).toBe(150);
  });

  it('removes a spot from a smooth area', () => {
    const pixels = ramp(80, 60);
    const spot = ellipseMask(80, 60, { x: 36, y: 26, width: 8, height: 8 });
    for (let i = 0; i < spot.data.length; i++) {
      if (spot.data[i]) pixels.data.set([255, 0, 0], i * 4);
    }
    const out = spotHeal(pixels, spot);
    const expected = Math.round((40 / 79) * 255);
    expect(Math.abs(redAt(out, 40, 30) - expected)).toBeLessThan(12);
    expect(out.data[(30 * 80 + 40) * 4 + 1]).toBeGreaterThan(expected - 12);
  });
});
