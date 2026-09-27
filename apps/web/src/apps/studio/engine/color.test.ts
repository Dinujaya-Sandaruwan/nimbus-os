import { describe, expect, it } from 'vitest';

import {
  fromLinear,
  hslToRgb,
  hsvToRgb,
  luminance,
  parseHex,
  rgbToHsl,
  rgbToHsv,
  toHex,
  toLinear,
} from './color';
import { cropPixels, createPixels, fillPixels, intersectRect, keepMasked, random } from './pixels';

describe('colour conversions', () => {
  const samples = [
    { r: 255, g: 0, b: 0 },
    { r: 12, g: 200, b: 99 },
    { r: 128, g: 128, b: 128 },
    { r: 250, g: 240, b: 10 },
    { r: 0, g: 0, b: 0 },
  ];

  it('round-trips through HSV and HSL', () => {
    for (const color of samples) {
      expect(hsvToRgb(rgbToHsv(color))).toEqual(color);
      expect(hslToRgb(rgbToHsl(color))).toEqual(color);
    }
  });

  it('knows the hue of the primaries', () => {
    expect(rgbToHsv({ r: 0, g: 255, b: 0 }).h).toBe(120);
    expect(rgbToHsl({ r: 0, g: 0, b: 255 }).h).toBe(240);
  });

  it('reads and writes hex', () => {
    expect(parseHex('#fa0')).toEqual({ r: 255, g: 170, b: 0 });
    expect(parseHex('0c64C8')).toEqual({ r: 12, g: 100, b: 200 });
    expect(parseHex('nope')).toBeNull();
    expect(toHex({ r: 12, g: 100, b: 200 })).toBe('#0c64c8');
  });

  it('weighs green brightest', () => {
    expect(luminance(0, 255, 0)).toBeGreaterThan(luminance(255, 0, 0));
    expect(luminance(255, 255, 255)).toBeCloseTo(255);
  });

  it('converts to linear light and back', () => {
    for (const v of [0, 1, 50, 128, 254, 255]) expect(fromLinear(toLinear(v))).toBeCloseTo(v, 6);
  });
});

describe('pixel buffers', () => {
  it('clips rectangles to the area', () => {
    expect(intersectRect({ x: -5, y: 2, width: 10, height: 100 }, 20, 20)).toEqual({
      x: 0,
      y: 2,
      width: 5,
      height: 18,
    });
    expect(intersectRect({ x: 30, y: 0, width: 5, height: 5 }, 20, 20)).toBeNull();
  });

  it('crops, leaving outside areas transparent', () => {
    const pixels = fillPixels(createPixels(4, 4), 10, 20, 30);
    const crop = cropPixels(pixels, { x: 2, y: 2, width: 4, height: 4 });
    expect(Array.from(crop.data.subarray(0, 4))).toEqual([10, 20, 30, 255]);
    expect(Array.from(crop.data.subarray((2 * 4 + 2) * 4, (2 * 4 + 2) * 4 + 4))).toEqual([
      0, 0, 0, 0,
    ]);
  });

  it('keeps changes only where the mask covers them', () => {
    const original = fillPixels(createPixels(2, 1), 0, 0, 0);
    const changed = fillPixels(createPixels(2, 1), 200, 200, 200);
    keepMasked(original, changed, { width: 2, height: 1, data: new Uint8Array([255, 0]) });
    expect(Array.from(changed.data)).toEqual([200, 200, 200, 255, 0, 0, 0, 255]);
  });

  it('offsets the mask for moved layers', () => {
    const original = fillPixels(createPixels(1, 1), 0, 0, 0);
    const changed = fillPixels(createPixels(1, 1), 100, 100, 100);
    keepMasked(original, changed, { width: 2, height: 1, data: new Uint8Array([0, 255]) }, 1, 0);
    expect(changed.data[0]).toBe(100);
  });

  it('repeats random numbers for a seed', () => {
    const a = random(7);
    const b = random(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
