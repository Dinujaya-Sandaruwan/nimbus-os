import { describe, expect, it } from 'vitest';

import { BLACK, WHITE } from '../color';
import { createPixels, fillPixels, type Pixels } from '../pixels';
import { boxesForGauss, gaussianBlur, motionBlur } from './blur';
import { pinch, twirl, warp } from './distort';
import { FILTERS, defaultFilterValues, findFilter, runFilter } from './index';
import { addNoise, median } from './noise';
import { renderClouds } from './render';
import { highPass, unsharpMask } from './sharpen';
import { findEdges, mosaic, solarize } from './stylize';

const context = { foreground: BLACK, background: WHITE, seed: 7 };

/** A square with its left half black and right half white. */
function split(size = 16): Pixels {
  const pixels = createPixels(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = x < size / 2 ? 0 : 255;
      pixels.data.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  return pixels;
}

function red(pixels: Pixels, x: number, y: number): number {
  return pixels.data[(y * pixels.width + x) * 4] ?? 0;
}

describe('blur', () => {
  it('picks box sizes that approximate a Gaussian', () => {
    const boxes = boxesForGauss(4);
    expect(boxes).toHaveLength(3);
    const variance = boxes.reduce((sum, r) => sum + ((2 * r + 1) ** 2 - 1) / 12, 0);
    expect(Math.sqrt(variance)).toBeCloseTo(4, 0);
  });

  it('leaves flat colour alone', () => {
    const flat = fillPixels(createPixels(10, 10), 40, 80, 120);
    const out = gaussianBlur(flat, 3);
    expect(Array.from(out.data.subarray(44, 48))).toEqual([40, 80, 120, 255]);
  });

  it('softens an edge', () => {
    const out = gaussianBlur(split(), 2);
    expect(red(out, 7, 8)).toBeGreaterThan(20);
    expect(red(out, 8, 8)).toBeLessThan(235);
    expect(red(out, 0, 8)).toBe(0);
  });

  it("doesn't darken colour next to transparency", () => {
    const pixels = createPixels(9, 1);
    pixels.data.set([255, 0, 0, 255], 4 * 4);
    const out = gaussianBlur(pixels, 1.5);
    expect(out.data[3 * 4]).toBe(255);
    expect(out.data[3 * 4 + 3]).toBeGreaterThan(0);
    expect(out.data[3 * 4 + 3]).toBeLessThan(255);
  });

  it('only blurs along the motion', () => {
    const out = motionBlur(split(), 90, 8);
    // A vertical streak leaves a vertical edge sharp.
    expect(red(out, 7, 8)).toBe(0);
    expect(red(out, 8, 8)).toBe(255);
  });
});

describe('sharpen', () => {
  it('increases contrast at edges', () => {
    const soft = gaussianBlur(split(), 2);
    const out = unsharpMask(soft, 1, 1, 0);
    expect(red(out, 6, 8)).toBeLessThan(red(soft, 6, 8));
    expect(red(out, 9, 8)).toBeGreaterThan(red(soft, 9, 8));
  });

  it('respects a threshold', () => {
    const pixels = fillPixels(createPixels(8, 8), 100, 100, 100);
    pixels.data[0] = 104;
    const out = unsharpMask(pixels, 2, 1, 10);
    expect(Array.from(out.data)).toEqual(Array.from(pixels.data));
  });

  it('turns flat areas middle grey with high pass', () => {
    const out = highPass(fillPixels(createPixels(6, 6), 30, 200, 90), 2);
    expect(Array.from(out.data.subarray(0, 3))).toEqual([128, 128, 128]);
  });
});

describe('noise', () => {
  it('is repeatable for a seed', () => {
    const flat = fillPixels(createPixels(8, 8), 128, 128, 128);
    const a = addNoise(flat, 40, true, false, 3);
    const b = addNoise(flat, 40, true, false, 3);
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
    expect(Array.from(a.data)).not.toEqual(Array.from(flat.data));
  });

  it('changes channels together when monochromatic', () => {
    const out = addNoise(fillPixels(createPixels(4, 4), 128, 128, 128), 60, false, true, 1);
    for (let i = 0; i < out.data.length; i += 4) {
      expect(out.data[i]).toBe(out.data[i + 1]);
      expect(out.data[i + 1]).toBe(out.data[i + 2]);
    }
  });

  it('removes a speck with median', () => {
    const pixels = fillPixels(createPixels(7, 7), 50, 50, 50);
    pixels.data.set([255, 255, 255], (3 * 7 + 3) * 4);
    expect(red(median(pixels, 1), 3, 3)).toBe(50);
  });
});

describe('stylize', () => {
  it('finds edges as dark lines on white', () => {
    const out = findEdges(split());
    expect(red(out, 2, 8)).toBe(255);
    expect(red(out, 8, 8)).toBeLessThan(128);
  });

  it('averages each mosaic cell', () => {
    const out = mosaic(split(4), 4);
    expect(red(out, 0, 0)).toBe(128);
    expect(red(out, 3, 3)).toBe(128);
  });

  it('solarizes the bright half', () => {
    const out = solarize(split(4));
    expect(red(out, 0, 0)).toBe(0);
    expect(red(out, 3, 0)).toBe(0);
  });
});

describe('distort', () => {
  it('copies pixels through an identity warp', () => {
    const pixels = split(8);
    expect(Array.from(warp(pixels, (x, y) => [x, y]).data)).toEqual(Array.from(pixels.data));
  });

  it('leaves the centre and outside of a twirl alone', () => {
    const pixels = split(17);
    const out = twirl(pixels, 180);
    expect(red(out, 0, 0)).toBe(red(pixels, 0, 0));
    expect(red(out, 8, 8)).toBe(red(pixels, 8, 8));
    // Near the middle the halves have swapped sides.
    expect(red(out, 7, 8)).toBeGreaterThan(128);
  });

  it('pinches toward and bulges from the centre', () => {
    const pixels = split(17);
    const pinched = pinch(pixels, 100);
    const bulged = pinch(pixels, -100);
    expect(red(pinched, 9, 8)).toBeGreaterThanOrEqual(red(bulged, 9, 8));
  });
});

describe('render', () => {
  it('draws clouds between the two colours', () => {
    const out = renderClouds(32, 32, BLACK, WHITE, { scale: 8, seed: 2 });
    let low = 255;
    let high = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      low = Math.min(low, out.data[i] ?? 0);
      high = Math.max(high, out.data[i] ?? 0);
      expect(out.data[i + 3]).toBe(255);
    }
    expect(high - low).toBeGreaterThan(60);
  });
});

describe('filter registry', () => {
  it('has unique ids and sensible defaults', () => {
    const ids = new Set(FILTERS.map((f) => f.id));
    expect(ids.size).toBe(FILTERS.length);
    for (const filter of FILTERS) {
      for (const param of filter.params) {
        if (param.kind === 'range') {
          expect(param.default, `${filter.id}.${param.key}`).toBeGreaterThanOrEqual(param.min);
          expect(param.default, `${filter.id}.${param.key}`).toBeLessThanOrEqual(param.max);
        }
      }
    }
  });

  it('runs every filter at its defaults without changing the input', () => {
    const pixels = split(12);
    const before = Array.from(pixels.data);
    for (const filter of FILTERS) {
      const out = filter.apply(pixels, defaultFilterValues(filter), context);
      expect(out.width, filter.id).toBe(12);
      expect(out.data.length, filter.id).toBe(pixels.data.length);
      expect(Array.from(pixels.data), filter.id).toEqual(before);
    }
  });

  it('copies the input for an unknown filter', () => {
    const pixels = split(4);
    expect(findFilter('nope')).toBeUndefined();
    expect(Array.from(runFilter('nope', pixels, {}, context).data)).toEqual(
      Array.from(pixels.data),
    );
  });
});
