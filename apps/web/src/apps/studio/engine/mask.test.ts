import { describe, expect, it } from 'vitest';

import {
  cloneMask,
  combineMasks,
  cropMask,
  ellipseMask,
  invertMask,
  isMaskEmpty,
  maskAt,
  maskBounds,
  polygonMask,
  rectMask,
  resizeMask,
  translateMask,
  type Mask,
} from './mask';
import {
  borderMask,
  colorRangeMask,
  contractMask,
  distanceTransform,
  expandMask,
  featherMask,
  magicWand,
  maskFromAlpha,
  maskOutline,
  strokeMask,
} from './mask-ops';
import { createPixels, fillPixels } from './pixels';

function count(mask: Mask, threshold = 128): number {
  return mask.data.reduce((n, v) => n + (v >= threshold ? 1 : 0), 0);
}

describe('mask shapes', () => {
  it('covers a rectangle, with partial edges', () => {
    const mask = rectMask(10, 10, { x: 2, y: 3, width: 4, height: 2 });
    expect(count(mask)).toBe(8);
    expect(maskBounds(mask)).toEqual({ x: 2, y: 3, width: 4, height: 2 });
    const half = rectMask(4, 1, { x: 0.5, y: 0, width: 2, height: 1 });
    expect(Array.from(half.data)).toEqual([128, 255, 128, 0]);
  });

  it('clips shapes to the mask', () => {
    const mask = rectMask(4, 4, { x: -5, y: -5, width: 7, height: 7 });
    expect(maskBounds(mask)).toEqual({ x: 0, y: 0, width: 2, height: 2 });
  });

  it('fills an ellipse of about the right area', () => {
    const mask = ellipseMask(40, 40, { x: 0, y: 0, width: 40, height: 20 });
    const area = mask.data.reduce((sum, v) => sum + v / 255, 0);
    expect(area).toBeCloseTo(Math.PI * 20 * 10, -1);
    expect(maskAt(mask, 20, 10)).toBe(255);
    expect(maskAt(mask, 0, 0)).toBe(0);
  });

  it('fills a polygon with exact area', () => {
    const triangle = polygonMask(20, 20, [
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 0, y: 20 },
    ]);
    const area = triangle.data.reduce((sum, v) => sum + v / 255, 0);
    expect(area).toBeCloseTo(200, -1);
    expect(maskAt(triangle, 2, 2)).toBe(255);
    expect(maskAt(triangle, 18, 18)).toBe(0);
  });
});

describe('combining masks', () => {
  const a = rectMask(6, 1, { x: 0, y: 0, width: 4, height: 1 });
  const b = rectMask(6, 1, { x: 2, y: 0, width: 4, height: 1 });

  it('adds, subtracts and intersects', () => {
    expect(Array.from(combineMasks(a, b, 'add').data)).toEqual([255, 255, 255, 255, 255, 255]);
    expect(Array.from(combineMasks(a, b, 'subtract').data)).toEqual([255, 255, 0, 0, 0, 0]);
    expect(Array.from(combineMasks(a, b, 'intersect').data)).toEqual([0, 0, 255, 255, 0, 0]);
    expect(Array.from(combineMasks(a, b, 'replace').data)).toEqual(Array.from(b.data));
    expect(Array.from(combineMasks(null, b, 'subtract').data)).toEqual(Array.from(b.data));
  });

  it('inverts', () => {
    expect(Array.from(invertMask(a).data)).toEqual([0, 0, 0, 0, 255, 255]);
    expect(
      isMaskEmpty(
        invertMask(invertMask(invertMask(rectMask(2, 2, { x: 0, y: 0, width: 2, height: 2 })))),
      ),
    ).toBe(true);
  });

  it('moves, crops and resizes', () => {
    expect(Array.from(translateMask(a, 1, 0).data)).toEqual([0, 255, 255, 255, 255, 0]);
    expect(Array.from(cropMask(a, { x: 2, y: 0, width: 4, height: 1 }).data)).toEqual([
      255, 255, 0, 0,
    ]);
    const big = resizeMask(rectMask(2, 2, { x: 0, y: 0, width: 1, height: 2 }), 4, 4);
    expect(maskAt(big, 0, 0)).toBe(255);
    expect(maskAt(big, 3, 0)).toBe(0);
  });
});

describe('refining selections', () => {
  const square = rectMask(20, 20, { x: 5, y: 5, width: 10, height: 10 });

  it('measures distance to the nearest selected pixel', () => {
    const d = distanceTransform(5, 1, (i) => i === 0);
    expect(Array.from(d)).toEqual([0, 1, 2, 3, 4]);
    const diagonal = distanceTransform(3, 3, (i) => i === 0);
    expect(diagonal[8]).toBeCloseTo(Math.SQRT2 * 2);
  });

  it('expands and contracts by whole pixels', () => {
    expect(maskBounds(expandMask(square, 2), 128)).toEqual({ x: 3, y: 3, width: 14, height: 14 });
    expect(maskBounds(contractMask(square, 2), 128)).toEqual({ x: 7, y: 7, width: 6, height: 6 });
  });

  it('makes a border around the edge', () => {
    const border = borderMask(square, 4);
    expect(maskAt(border, 10, 10)).toBe(0);
    expect(maskAt(border, 5, 10)).toBeGreaterThan(128);
    expect(maskAt(border, 0, 0)).toBe(0);
  });

  it('strokes inside, across or outside the edge', () => {
    const inside = strokeMask(square, 2, 'inside');
    expect([maskAt(inside, 5, 10), maskAt(inside, 4, 10), maskAt(inside, 10, 10)]).toEqual([
      255, 0, 0,
    ]);
    const outside = strokeMask(square, 2, 'outside');
    expect([maskAt(outside, 4, 10), maskAt(outside, 5, 10), maskAt(outside, 2, 10)]).toEqual([
      255, 0, 0,
    ]);
  });

  it('feathers the edge but keeps the middle', () => {
    const soft = featherMask(square, 4);
    expect(maskAt(soft, 10, 10)).toBeGreaterThan(240);
    const edge = maskAt(soft, 5, 10);
    expect(edge).toBeGreaterThan(60);
    expect(edge).toBeLessThan(220);
  });

  it('outlines a square with four merged edges', () => {
    const outline = maskOutline(rectMask(6, 6, { x: 1, y: 1, width: 3, height: 2 }));
    expect(Array.from(outline)).toEqual([1, 1, 4, 1, 1, 3, 4, 3, 1, 1, 1, 3, 4, 1, 4, 3]);
    expect(
      maskOutline(cloneMask(rectMask(3, 3, { x: 0, y: 0, width: 0, height: 0 }))),
    ).toHaveLength(0);
  });
});

describe('selecting from the image', () => {
  // Left half red, right half blue, with a red pixel inside the blue.
  const pixels = createPixels(6, 3);
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 6; x++) {
      pixels.data.set(x < 3 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * 6 + x) * 4);
    }
  }
  pixels.data.set([250, 5, 0, 255], (1 * 6 + 5) * 4);

  it('selects connected similar colours', () => {
    const wand = magicWand(pixels, 0, 0, { tolerance: 10, contiguous: true, antialias: false });
    expect(count(wand)).toBe(9);
    expect(maskAt(wand, 5, 1)).toBe(0);
  });

  it('selects every similar colour when not contiguous', () => {
    const wand = magicWand(pixels, 0, 0, { tolerance: 10, contiguous: false, antialias: false });
    expect(count(wand)).toBe(10);
  });

  it('respects tolerance', () => {
    const strict = magicWand(pixels, 0, 0, { tolerance: 2, contiguous: false, antialias: false });
    expect(count(strict)).toBe(9);
  });

  it('selects by colour range and by opacity', () => {
    const blue = colorRangeMask(pixels, 'sampled', 40, { r: 0, g: 0, b: 255 });
    expect(count(blue)).toBe(8);
    const faded = fillPixels(createPixels(2, 1), 0, 0, 0, 90);
    expect(Array.from(maskFromAlpha(faded).data)).toEqual([90, 90]);
  });
});
