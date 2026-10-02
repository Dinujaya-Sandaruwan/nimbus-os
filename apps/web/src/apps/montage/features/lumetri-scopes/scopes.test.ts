import { describe, expect, it } from 'vitest';

import type { FrameSample } from '../../shared/render/program-feed';
import { histogramCounts, LEVELS, vectorCounts, vectorPosition, waveformCounts } from './scopes';

/** A frame of `colors` as vertical stripes, each `height` tall. */
function stripes(colors: [number, number, number][], height = 2): FrameSample {
  const width = colors.length;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    colors.forEach(([r, g, b], x) => {
      pixels.set([r, g, b, 255], (y * width + x) * 4);
    });
  return { pixels, width, height };
}

describe('Lumetri Scopes', () => {
  it('stacks each column’s pixels at their level, white at the top', () => {
    const frame = stripes([
      [255, 255, 255],
      [0, 0, 0],
      [255, 0, 0],
    ]);
    const luma = waveformCounts(frame, 'luma', 3);
    expect(luma[0 * 3 + 0]).toBe(2);
    expect(luma[(LEVELS - 1) * 3 + 1]).toBe(2);
    expect(luma[(LEVELS - 1 - 54) * 3 + 2]).toBe(2);
    const red = waveformCounts(frame, 0, 3);
    expect(red[0 * 3 + 2]).toBe(2);
    // Two columns of the frame into one of the scope.
    const narrow = waveformCounts(frame, 'luma', 1);
    expect(narrow.reduce((a, b) => a + b, 0)).toBe(6);
  });

  it('puts grey at the vectorscope’s centre and colours towards their hue', () => {
    expect(vectorPosition(0.5, 0.5, 0.5, 200)).toEqual([100, 100]);
    const [rx, ry] = vectorPosition(1, 0, 0, 200);
    expect(ry).toBeLessThan(100);
    expect(rx).toBeLessThan(100);
    const [bx] = vectorPosition(0, 0, 1, 200);
    expect(bx).toBeGreaterThan(180);
    const { counts, colors } = vectorCounts(stripes([[128, 128, 128]]), 64);
    const centre = 32 * 64 + 32;
    expect(counts[centre]).toBe(2);
    expect(colors[centre * 3]).toBeCloseTo((2 * 128) / 255);
  });

  it('counts each channel’s levels and luma for the histogram', () => {
    const h = histogramCounts(
      stripes([
        [255, 0, 0],
        [0, 0, 255],
      ]),
    );
    expect(h.red[255]).toBe(2);
    expect(h.red[0]).toBe(2);
    expect(h.blue[255]).toBe(2);
    expect(h.green[0]).toBe(4);
    expect(h.luma[54]).toBe(2);
    expect(h.luma[18]).toBe(2);
  });
});
