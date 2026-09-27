import { describe, expect, it } from 'vitest';

import { BLEND_MODES, blendInto, mixInto, type BlendMode } from './blend';
import { createMask } from './mask';
import { createPixels, fillPixels, type Pixels } from './pixels';

function solid(r: number, g: number, b: number, a = 255, size = 1): Pixels {
  return fillPixels(createPixels(size, size), r, g, b, a);
}

function blendOne(
  mode: BlendMode,
  backdrop: [number, number, number, number],
  source: [number, number, number, number],
  opacity = 1,
): number[] {
  const b = solid(...backdrop);
  blendInto(b, solid(...source), { mode, opacity });
  return Array.from(b.data);
}

describe('blend modes', () => {
  it('has labels for every mode and no duplicates', () => {
    expect(new Set(BLEND_MODES).size).toBe(BLEND_MODES.length);
    expect(BLEND_MODES).toHaveLength(27);
  });

  it('computes the classic modes', () => {
    const b: [number, number, number, number] = [200, 100, 50, 255];
    const s: [number, number, number, number] = [100, 100, 200, 255];
    expect(blendOne('normal', b, s)).toEqual([100, 100, 200, 255]);
    expect(blendOne('multiply', b, s)).toEqual([78, 39, 39, 255]);
    expect(blendOne('screen', b, s)).toEqual([222, 161, 211, 255]);
    expect(blendOne('darken', b, s)).toEqual([100, 100, 50, 255]);
    expect(blendOne('lighten', b, s)).toEqual([200, 100, 200, 255]);
    expect(blendOne('difference', b, s)).toEqual([100, 0, 150, 255]);
    expect(blendOne('linear-dodge', b, s)).toEqual([255, 200, 250, 255]);
    expect(blendOne('subtract', b, s)).toEqual([100, 0, 0, 255]);
    expect(blendOne('linear-burn', b, s)).toEqual([45, 0, 0, 255]);
  });

  it('keeps the backdrop where a mode is neutral', () => {
    const b: [number, number, number, number] = [37, 140, 220, 255];
    expect(blendOne('multiply', b, [255, 255, 255, 255])).toEqual(b);
    expect(blendOne('screen', b, [0, 0, 0, 255])).toEqual(b);
    // 128 is a hair over middle grey, so overlay may lift by a level.
    blendOne('overlay', b, [128, 128, 128, 255])
      .slice(0, 3)
      .forEach((v, i) => expect(Math.abs(v - (b[i] ?? 0))).toBeLessThanOrEqual(1));
    expect(blendOne('divide', b, [255, 255, 255, 255])).toEqual(b);
  });

  it('thresholds with hard mix', () => {
    expect(blendOne('hard-mix', [200, 50, 128, 255], [100, 100, 127, 255])).toEqual([
      255, 0, 255, 255,
    ]);
  });

  it('takes hue from the source and lightness from the backdrop', () => {
    const [r = 0, g = 0, b = 0] = blendOne('color', [128, 128, 128, 255], [255, 0, 0, 255]);
    expect(r).toBeGreaterThan(g);
    expect(g).toBe(b);
    expect(0.3 * r + 0.59 * g + 0.11 * b).toBeCloseTo(128, -1);
    const lum = blendOne('luminosity', [255, 0, 0, 255], [128, 128, 128, 255]);
    expect(lum[0]).toBeGreaterThan(lum[1] ?? 0);
  });

  it('picks the darker or lighter whole colour', () => {
    expect(blendOne('darker-color', [10, 200, 10, 255], [100, 100, 100, 255])).toEqual([
      100, 100, 100, 255,
    ]);
    expect(blendOne('lighter-color', [10, 200, 10, 255], [100, 100, 100, 255])).toEqual([
      10, 200, 10, 255,
    ]);
  });

  it('dissolves to all or nothing per pixel', () => {
    const backdrop = solid(0, 0, 0, 255, 32);
    blendInto(backdrop, solid(255, 255, 255, 255, 32), { mode: 'dissolve', opacity: 0.5 });
    let white = 0;
    for (let i = 0; i < backdrop.data.length; i += 4) {
      const v = backdrop.data[i] ?? 0;
      expect([0, 255]).toContain(v);
      if (v === 255) white++;
    }
    expect(white / (32 * 32)).toBeGreaterThan(0.4);
    expect(white / (32 * 32)).toBeLessThan(0.6);
  });
});

describe('compositing', () => {
  it('mixes by opacity', () => {
    expect(blendOne('normal', [0, 0, 0, 255], [255, 255, 255, 255], 0.5)).toEqual([
      128, 128, 128, 255,
    ]);
  });

  it('shows the source unblended over transparency', () => {
    expect(blendOne('multiply', [0, 0, 0, 0], [200, 100, 50, 255])).toEqual([200, 100, 50, 255]);
    expect(blendOne('normal', [0, 0, 0, 0], [200, 100, 50, 128])).toEqual([200, 100, 50, 128]);
  });

  it('combines two half-transparent layers', () => {
    const out = blendOne('normal', [255, 0, 0, 128], [0, 0, 255, 128]);
    expect(out[3]).toBe(192);
    expect(out[2]).toBeGreaterThan(out[0] ?? 0);
  });

  it('keeps the backdrop alpha when asked', () => {
    const backdrop = solid(0, 0, 0, 100);
    blendInto(backdrop, solid(255, 255, 255), { mode: 'normal', opacity: 1, preserveAlpha: true });
    expect(Array.from(backdrop.data)).toEqual([255, 255, 255, 100]);
    const empty = solid(0, 0, 0, 0);
    blendInto(empty, solid(255, 255, 255), { mode: 'normal', opacity: 1, preserveAlpha: true });
    expect(Array.from(empty.data)).toEqual([0, 0, 0, 0]);
  });

  it('positions the source and limits it to a rect and a mask', () => {
    const backdrop = solid(0, 0, 0, 255, 4);
    const mask = createMask(4, 4);
    mask.data[1 * 4 + 1] = 255;
    mask.data[1 * 4 + 2] = 255;
    blendInto(backdrop, solid(255, 255, 255, 255, 2), {
      mode: 'normal',
      opacity: 1,
      x: 1,
      y: 1,
      rect: { x: 0, y: 0, width: 4, height: 2 },
      mask: { mask, x: 0, y: 0, outside: 0 },
    });
    const white = [];
    for (let i = 0; i < 16; i++) if (backdrop.data[i * 4] === 255) white.push(i);
    expect(white).toEqual([5, 6]);
  });

  it('mixes an adjusted copy by amount', () => {
    const backdrop = solid(0, 0, 0, 255, 2);
    mixInto(backdrop, solid(200, 200, 200, 255, 2), 0.5, { x: 0, y: 0, width: 1, height: 2 });
    expect(backdrop.data[0]).toBe(100);
    expect(backdrop.data[4]).toBe(0);
  });
});
