import { describe, expect, it } from 'vitest';

import {
  ADJUSTMENT_NAMES,
  applyAdjustment,
  defaultAdjustment,
  isNeutral,
  levelsLut,
  type Adjustment,
  type AdjustmentKind,
} from './adjustments';
import { luminance } from './color';
import {
  autoColor,
  autoContrast,
  autoTone,
  clippedRange,
  equalize,
  histogram,
  histogramStats,
} from './histogram';
import { createPixels, type Pixels } from './pixels';

function pixelsOf(...colors: [number, number, number][]): Pixels {
  const pixels = createPixels(colors.length, 1);
  colors.forEach(([r, g, b], i) => pixels.data.set([r, g, b, 255], i * 4));
  return pixels;
}

function colorAt(pixels: Pixels, i = 0): number[] {
  return Array.from(pixels.data.subarray(i * 4, i * 4 + 3));
}

function apply(adjustment: Adjustment, ...colors: [number, number, number][]): Pixels {
  return applyAdjustment(pixelsOf(...colors), adjustment);
}

describe('adjustments', () => {
  const kinds = Object.keys(ADJUSTMENT_NAMES) as AdjustmentKind[];
  const neutralKinds = kinds.filter(
    (k) =>
      ![
        'invert',
        'posterize',
        'threshold',
        'gradient-map',
        'desaturate',
        'black-white',
        'photo-filter',
      ].includes(k),
  );

  it('changes nothing at their defaults', () => {
    const colors: [number, number, number][] = [
      [10, 200, 90],
      [255, 255, 255],
      [0, 0, 0],
      [120, 60, 30],
    ];
    for (const kind of neutralKinds) {
      const adjustment = defaultAdjustment(kind);
      expect(isNeutral(adjustment), kind).toBe(true);
      const out = apply(adjustment, ...colors);
      colors.forEach((color, i) => {
        colorAt(out, i).forEach((v, c) =>
          expect(Math.abs(v - (color[c] ?? 0)), kind).toBeLessThanOrEqual(1),
        );
      });
    }
  });

  it('keeps alpha', () => {
    const pixels = createPixels(1, 1);
    pixels.data.set([100, 100, 100, 77]);
    for (const kind of kinds) {
      const copy = { ...pixels, data: pixels.data.slice() };
      applyAdjustment(copy, defaultAdjustment(kind));
      expect(copy.data[3], kind).toBe(77);
    }
  });

  it('inverts', () => {
    expect(colorAt(apply({ kind: 'invert' }, [0, 100, 255]))).toEqual([255, 155, 0]);
  });

  it('brightens and darkens without clipping the ends', () => {
    const brighter = apply(
      { kind: 'brightness-contrast', brightness: 50, contrast: 0 },
      [128, 0, 255],
    );
    expect(colorAt(brighter)[0]).toBeGreaterThan(150);
    expect(colorAt(brighter).slice(1)).toEqual([0, 255]);
    const darker = apply(
      { kind: 'brightness-contrast', brightness: -50, contrast: 0 },
      [128, 128, 128],
    );
    expect(colorAt(darker)[0]).toBeLessThan(110);
  });

  it('adds contrast around the middle', () => {
    const out = apply(
      { kind: 'brightness-contrast', brightness: 0, contrast: 50 },
      [100, 128, 160],
    );
    const [low = 0, mid = 0, high = 0] = colorAt(out);
    expect(low).toBeLessThan(100);
    expect(Math.abs(mid - 128)).toBeLessThanOrEqual(1);
    expect(high).toBeGreaterThan(160);
  });

  it('maps levels', () => {
    const lut = levelsLut({
      inputBlack: 50,
      inputWhite: 200,
      gamma: 1,
      outputBlack: 0,
      outputWhite: 255,
    });
    expect(lut[50]).toBe(0);
    expect(lut[125]).toBe(128);
    expect(lut[220]).toBe(255);
    const brighter = levelsLut({
      inputBlack: 0,
      inputWhite: 255,
      gamma: 2,
      outputBlack: 0,
      outputWhite: 255,
    });
    expect(brighter[64]).toBeGreaterThan(64);
  });

  it('applies per-channel curves after the master one', () => {
    const adjustment = defaultAdjustment('curves');
    if (adjustment.kind !== 'curves') throw new Error();
    adjustment.channels.r = [
      { x: 0, y: 255 },
      { x: 255, y: 0 },
    ];
    expect(colorAt(applyAdjustment(pixelsOf([0, 0, 0]), adjustment))).toEqual([255, 0, 0]);
  });

  it('rotates hue', () => {
    const out = apply(
      { kind: 'hue-saturation', hue: 120, saturation: 0, lightness: 0, colorize: false },
      [255, 0, 0],
    );
    expect(colorAt(out)).toEqual([0, 255, 0]);
  });

  it('desaturates fully at −100 saturation', () => {
    const out = apply(
      { kind: 'hue-saturation', hue: 0, saturation: -100, lightness: 0, colorize: false },
      [200, 50, 50],
    );
    const [r, g, b] = colorAt(out);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });

  it('colorizes', () => {
    const out = apply(
      { kind: 'hue-saturation', hue: 240, saturation: 50, lightness: 0, colorize: true },
      [128, 128, 128],
    );
    const [r = 0, , b = 0] = colorAt(out);
    expect(b).toBeGreaterThan(r);
  });

  it('turns colours to grey by their weights', () => {
    const bw = defaultAdjustment('black-white');
    expect(colorAt(apply(bw, [255, 0, 0]))).toEqual([102, 102, 102]);
    expect(colorAt(apply(bw, [128, 128, 128]))).toEqual([128, 128, 128]);
    // Yellow is red plus green: min + mid × yellows + (max − mid) × reds.
    expect(colorAt(apply(bw, [255, 255, 0]))).toEqual([153, 153, 153]);
  });

  it('exposes in linear light', () => {
    const out = apply({ kind: 'exposure', exposure: 1, offset: 0, gamma: 1 }, [100, 100, 100]);
    expect(colorAt(out)[0]).toBeGreaterThan(130);
  });

  it('posterizes and thresholds', () => {
    expect(colorAt(apply({ kind: 'posterize', levels: 2 }, [100, 130, 250]))).toEqual([
      0, 255, 255,
    ]);
    expect(
      colorAt(apply({ kind: 'threshold', level: 128 }, [200, 200, 200], [20, 20, 20]), 1),
    ).toEqual([0, 0, 0]);
  });

  it('maps brightness through a gradient', () => {
    const map = defaultAdjustment('gradient-map');
    expect(colorAt(apply(map, [255, 255, 255]))).toEqual([255, 255, 255]);
    if (map.kind === 'gradient-map') map.reverse = true;
    expect(colorAt(apply(map, [255, 255, 255]))).toEqual([0, 0, 0]);
  });

  it('mixes channels', () => {
    const mixer = defaultAdjustment('channel-mixer');
    if (mixer.kind !== 'channel-mixer') throw new Error();
    mixer.red = [0, 0, 100, 0];
    expect(colorAt(applyAdjustment(pixelsOf([10, 20, 30]), mixer))).toEqual([30, 20, 30]);
  });

  it('warms with a photo filter but keeps brightness', () => {
    const out = apply(defaultAdjustment('photo-filter'), [128, 128, 128]);
    const [r = 0, g = 0, b = 0] = colorAt(out);
    expect(r).toBeGreaterThan(b);
    expect(Math.abs(luminance(r, g, b) - 128)).toBeLessThan(2);
  });

  it('shifts midtones with color balance', () => {
    const balance = defaultAdjustment('color-balance');
    if (balance.kind !== 'color-balance') throw new Error();
    balance.midtones = [60, 0, 0];
    balance.preserveLuminosity = false;
    const [r = 0, g = 0] = colorAt(applyAdjustment(pixelsOf([128, 128, 128]), balance));
    expect(r).toBeGreaterThan(g);
  });

  it('boosts dull colours more with vibrance', () => {
    const out = apply(
      { kind: 'vibrance', vibrance: 80, saturation: 0 },
      [120, 110, 100],
      [255, 0, 0],
    );
    expect(colorAt(out, 0)[0]).toBeGreaterThan(120);
    expect(colorAt(out, 1)).toEqual([255, 0, 0]);
  });

  it('adds cyan to reds with selective color', () => {
    const selective = defaultAdjustment('selective-color');
    if (selective.kind !== 'selective-color') throw new Error();
    selective.ranges.reds = [50, 0, 0, 0];
    selective.relative = false;
    const out = applyAdjustment(pixelsOf([255, 0, 0], [0, 0, 255]), selective);
    expect(colorAt(out, 0)[0]).toBeLessThan(255);
    expect(colorAt(out, 1)).toEqual([0, 0, 255]);
  });
});

describe('histograms', () => {
  it('counts opaque pixels only', () => {
    const pixels = pixelsOf([0, 0, 0], [255, 255, 255]);
    pixels.data[7] = 0;
    const h = histogram(pixels);
    expect(h.count).toBe(1);
    expect(h.r[0]).toBe(1);
  });

  it('gives statistics', () => {
    const levels = new Uint32Array(256);
    levels[10] = 1;
    levels[20] = 1;
    levels[30] = 2;
    expect(histogramStats(levels)).toMatchObject({ mean: 22.5, median: 20, count: 4 });
  });

  it('ignores a few stray pixels at the ends', () => {
    const levels = new Uint32Array(256);
    levels[0] = 1;
    levels[50] = 5000;
    levels[200] = 5000;
    expect(clippedRange(levels)).toEqual([50, 200]);
  });

  it('stretches a dull picture with auto contrast', () => {
    const pixels = pixelsOf([60, 60, 60], [180, 180, 180]);
    const out = applyAdjustment(pixels, autoContrast(histogram(pixels)));
    expect(colorAt(out, 0)).toEqual([0, 0, 0]);
    expect(colorAt(out, 1)).toEqual([255, 255, 255]);
  });

  it('removes a colour cast with auto tone and auto color', () => {
    const cast = (): Pixels => pixelsOf([40, 20, 20], [240, 200, 200], [140, 110, 110]);
    for (const auto of [autoTone, autoColor]) {
      const pixels = cast();
      applyAdjustment(pixels, auto(histogram(pixels)));
      expect(colorAt(pixels, 1)).toEqual([255, 255, 255]);
      const [r = 0, g = 0, b = 0] = colorAt(pixels, 2);
      expect(Math.abs(r - g)).toBeLessThan(30);
      expect(g).toBe(b);
    }
  });

  it('equalizes brightness', () => {
    const pixels = pixelsOf([10, 10, 10], [12, 12, 12], [14, 14, 14], [16, 16, 16]);
    equalize(pixels);
    expect(colorAt(pixels, 3)[0]).toBe(255);
    expect(colorAt(pixels, 1)[0]).toBeGreaterThan(60);
  });
});
