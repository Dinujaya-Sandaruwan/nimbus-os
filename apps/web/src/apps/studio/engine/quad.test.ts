import { describe, expect, it } from 'vitest';

import { createMask, maskAt } from './mask';
import {
  flipQuad,
  quadBounds,
  quadContains,
  quadMapper,
  rectToQuad,
  rotateQuad,
  scaleQuad,
  skewQuad,
  transformMask,
  wholeTranslation,
} from './quad';

const box = rectToQuad({ x: 0, y: 0, width: 10, height: 10 });
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe('transform boxes', () => {
  it('scales from the opposite handle, or the centre', () => {
    const wider = scaleQuad(box, 2, { x: 20, y: 10 }, { proportional: false, fromCentre: false });
    expect(quadBounds(wider)).toEqual({ x: 0, y: 0, width: 20, height: 10 });
    const even = scaleQuad(box, 2, { x: 20, y: 12 }, { proportional: true, fromCentre: false });
    expect(quadBounds(even)).toEqual({ x: 0, y: 0, width: 20, height: 20 });
    const centred = scaleQuad(box, 5, { x: 15, y: 5 }, { proportional: false, fromCentre: true });
    expect(quadBounds(centred)).toEqual({ x: -5, y: 0, width: 20, height: 10 });
  });

  it('scales a turned box along its own edges', () => {
    const turned = rotateQuad(box, 90);
    // After a quarter turn the right-edge handle points down.
    const longer = scaleQuad(
      turned,
      5,
      { x: 5, y: 15 },
      { proportional: false, fromCentre: false },
    );
    const bounds = quadBounds(longer);
    close(bounds.height, 15);
    close(bounds.width, 10);
  });

  it('rotates, flips and skews', () => {
    const half = rotateQuad(box, 180);
    close(half[0].x, 10);
    close(half[0].y, 10);
    expect(flipQuad(box, true)[0]).toEqual({ x: 10, y: 0 });
    const skewed = skewQuad(box, 4, { x: 3, y: 5 });
    expect(skewed[0]).toEqual({ x: 3, y: 0 });
    expect(skewed[3]).toEqual({ x: 0, y: 10 });
  });

  it('knows a whole-pixel move', () => {
    const rect = { x: 2, y: 3, width: 4, height: 4 };
    const quad = rectToQuad({ ...rect, x: 5, y: 1 });
    expect(wholeTranslation(rect, quad)).toEqual({ x: 3, y: -2 });
    expect(wholeTranslation(rect, rotateQuad(quad, 10))).toBeNull();
  });

  it('maps points and tells inside from outside', () => {
    const map = quadMapper({ x: 0, y: 0, width: 10, height: 10 }, rotateQuad(box, 90));
    const p = map({ x: 0, y: 0 });
    close(p.x, 10);
    close(p.y, 0);
    expect(quadContains(box, { x: 5, y: 5 })).toBe(true);
    expect(quadContains(box, { x: 11, y: 5 })).toBe(false);
  });

  it('warps a mask', () => {
    const mask = createMask(20, 20);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) mask.data[y * 20 + x] = 255;
    const rect = { x: 0, y: 0, width: 4, height: 4 };
    const bigger = transformMask(mask, rect, rectToQuad({ x: 0, y: 0, width: 8, height: 8 }));
    expect(maskAt(bigger, 6, 6)).toBe(255);
    expect(maskAt(bigger, 10, 10)).toBe(0);
  });
});
