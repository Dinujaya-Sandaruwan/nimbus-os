import { describe, expect, it } from 'vitest';

import { createPixels, fillPixels, type Pixels } from './pixels';
import { flipPixels, rectQuad, resizePixels, rotateQuarter, transformPixels } from './transform';

const at = (p: Pixels, x: number, y: number): number[] =>
  Array.from(p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 4));

/** 4×2: left half red, right half blue. */
function halves(): Pixels {
  const p = createPixels(4, 2);
  for (let y = 0; y < 2; y++) {
    for (let x = 0; x < 4; x++)
      p.data.set(x < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * 4 + x) * 4);
  }
  return p;
}

describe('resizing', () => {
  it('averages areas when shrinking', () => {
    const out = resizePixels(halves(), 2, 1);
    expect(at(out, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(out, 1, 0)).toEqual([0, 0, 255, 255]);
    const single = resizePixels(halves(), 1, 1);
    expect(at(single, 0, 0)).toEqual([128, 0, 128, 255]);
  });

  it('keeps flat colour flat when enlarging', () => {
    const out = resizePixels(fillPixels(createPixels(3, 3), 10, 200, 30), 9, 9);
    expect(at(out, 4, 4)).toEqual([10, 200, 30, 255]);
    expect(at(out, 0, 0)).toEqual([10, 200, 30, 255]);
  });

  it('does not darken edges next to transparency', () => {
    const p = createPixels(2, 1);
    p.data.set([255, 255, 255, 255], 0);
    const out = resizePixels(p, 1, 1);
    expect(at(out, 0, 0)).toEqual([255, 255, 255, 128]);
  });

  it('copies exactly with nearest neighbour', () => {
    const out = resizePixels(halves(), 8, 4, 'nearest');
    expect(at(out, 3, 3)).toEqual([255, 0, 0, 255]);
    expect(at(out, 4, 0)).toEqual([0, 0, 255, 255]);
  });
});

describe('turning and flipping', () => {
  it('turns by quarters', () => {
    const turned = rotateQuarter(halves(), 1);
    expect([turned.width, turned.height]).toEqual([2, 4]);
    expect(at(turned, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(at(turned, 0, 3)).toEqual([0, 0, 255, 255]);
    expect(Array.from(rotateQuarter(turned, 3).data)).toEqual(Array.from(halves().data));
    expect(at(rotateQuarter(halves(), 2), 0, 0)).toEqual([0, 0, 255, 255]);
  });

  it('flips', () => {
    expect(at(flipPixels(halves(), true), 0, 0)).toEqual([0, 0, 255, 255]);
    const p = createPixels(1, 2);
    p.data.set([9, 9, 9, 255], 0);
    expect(at(flipPixels(p, false), 0, 1)).toEqual([9, 9, 9, 255]);
  });
});

describe('free transform', () => {
  it('maps onto an axis-aligned quad like a resize', () => {
    const { pixels, x, y } = transformPixels(halves(), [
      { x: 10, y: 10 },
      { x: 18, y: 10 },
      { x: 18, y: 14 },
      { x: 10, y: 14 },
    ]);
    expect([x, y, pixels.width, pixels.height]).toEqual([10, 10, 8, 4]);
    expect(at(pixels, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(at(pixels, 6, 2)).toEqual([0, 0, 255, 255]);
  });

  it('rotates a half turn', () => {
    const rect = { x: 0, y: 0, width: 4, height: 2 };
    const { pixels } = transformPixels(halves(), rectQuad(rect, { angle: 180 }), 'nearest');
    expect(at(pixels, 0, 0)).toEqual([0, 0, 255, 255]);
    expect(at(pixels, 3, 1)).toEqual([255, 0, 0, 255]);
  });

  it('distorts in perspective, leaving outside transparent', () => {
    const source = fillPixels(createPixels(10, 10), 0, 255, 0);
    const { pixels } = transformPixels(source, [
      { x: 4, y: 0 },
      { x: 16, y: 0 },
      { x: 20, y: 20 },
      { x: 0, y: 20 },
    ]);
    expect(at(pixels, 10, 10)).toEqual([0, 255, 0, 255]);
    expect(at(pixels, 0, 0)[3]).toBe(0);
  });

  it('scales and skews rectangles about their centre', () => {
    const quad = rectQuad({ x: 0, y: 0, width: 10, height: 10 }, { scaleX: 2 });
    expect(quad[0]).toEqual({ x: -5, y: 0 });
    const skewed = rectQuad({ x: 0, y: 0, width: 10, height: 10 }, { skewX: 45 });
    expect(skewed[0].x).toBeCloseTo(-5);
    expect(skewed[3].x).toBeCloseTo(5);
  });
});
