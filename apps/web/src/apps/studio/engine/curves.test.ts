import { describe, expect, it } from 'vitest';

import { curveLut, curveValues, IDENTITY_CURVE, isIdentityCurve, normalizeCurve } from './curves';
import { gradientLut, gradientPosition, renderGradient, twoColorStops } from './gradient';

describe('curves', () => {
  it('leaves levels alone with the default curve', () => {
    expect(isIdentityCurve(IDENTITY_CURVE)).toBe(true);
  });

  it('passes through every point', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 64, y: 100 },
      { x: 192, y: 200 },
      { x: 255, y: 255 },
    ];
    const lut = curveLut(points);
    expect(lut[64]).toBe(100);
    expect(lut[192]).toBe(200);
    // Brightens the midtones between them.
    expect(lut[128]).toBeGreaterThan(140);
  });

  it('holds the end values beyond the outer points', () => {
    const lut = curveLut([
      { x: 30, y: 10 },
      { x: 220, y: 240 },
    ]);
    expect(lut[0]).toBe(10);
    expect(lut[255]).toBe(240);
  });

  it('inverts with a falling line', () => {
    const lut = curveLut([
      { x: 0, y: 255 },
      { x: 255, y: 0 },
    ]);
    expect(lut[0]).toBe(255);
    expect(lut[100]).toBe(155);
  });

  it('keeps one point per level, in order', () => {
    expect(
      normalizeCurve([
        { x: 200, y: 1 },
        { x: 10, y: 2 },
        { x: 10.2, y: 3 },
      ]),
    ).toEqual([
      { x: 10, y: 3 },
      { x: 200, y: 1 },
    ]);
  });

  it('can overshoot before clamping, like other editors', () => {
    const values = curveValues([
      { x: 0, y: 0 },
      { x: 20, y: 250 },
      { x: 255, y: 255 },
    ]);
    expect(Math.max(...values)).toBeGreaterThan(255);
  });
});

describe('gradients', () => {
  const black = { r: 0, g: 0, b: 0 };
  const white = { r: 255, g: 255, b: 255 };

  it('interpolates between stops', () => {
    const lut = gradientLut(twoColorStops(black, white), 3);
    expect(Array.from(lut)).toEqual([0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255]);
  });

  it('measures positions for each shape', () => {
    const start = { x: 0, y: 0 };
    const end = { x: 10, y: 0 };
    expect(gradientPosition('linear', start, end, 5, 3)).toBeCloseTo(0.5);
    expect(gradientPosition('reflected', start, end, -5, 0)).toBeCloseTo(0.5);
    expect(gradientPosition('radial', start, end, 0, 5)).toBeCloseTo(0.5);
    expect(gradientPosition('diamond', start, end, 3, 5)).toBeCloseTo(0.5);
    expect(gradientPosition('angle', start, end, 0, -10)).toBeCloseTo(0.25);
  });

  it('draws a horizontal ramp', () => {
    const pixels = renderGradient(4, 1, {
      shape: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 4, y: 0 },
      stops: twoColorStops(black, white),
    });
    const reds = [0, 1, 2, 3].map((x) => pixels.data[x * 4] ?? 0);
    expect(reds[0]).toBeLessThan(reds[1] ?? 0);
    expect(reds[2]).toBeLessThan(reds[3] ?? 0);
  });
});
