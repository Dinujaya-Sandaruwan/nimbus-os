import { describe, expect, it } from 'vitest';

import {
  defaultEffect,
  EFFECT_ORDER,
  effectsMargin,
  hasEffects,
  renderEffects,
  type LayerEffects,
} from './effects';
import { createMask, rectMask, type Mask } from './mask';
import type { Pixels } from './pixels';

/** A 40×40 shape with a 20×20 square in the middle. */
function square(): Mask {
  return rectMask(40, 40, { x: 10, y: 10, width: 20, height: 20 });
}

const alphaAt = (p: Pixels, x: number, y: number): number => p.data[(y * p.width + x) * 4 + 3] ?? 0;

describe('layer effects', () => {
  it('has a default for every effect', () => {
    for (const key of EFFECT_ORDER) expect(defaultEffect(key).enabled).toBe(true);
  });

  it('knows whether anything is switched on and how far it reaches', () => {
    expect(hasEffects({})).toBe(false);
    expect(hasEffects({ stroke: { ...defaultEffect('stroke'), enabled: false } })).toBe(false);
    const effects: LayerEffects = { dropShadow: defaultEffect('dropShadow') };
    expect(hasEffects(effects)).toBe(true);
    expect(effectsMargin(effects)).toBeGreaterThanOrEqual(6 + 8);
    expect(effectsMargin({ colorOverlay: defaultEffect('colorOverlay') })).toBe(1);
  });

  it('casts a drop shadow away from the light', () => {
    const shadow = { ...defaultEffect('dropShadow'), angle: 90, distance: 5, size: 0 };
    const { below, above } = renderEffects(square(), { dropShadow: shadow });
    expect(above).toHaveLength(0);
    const piece = below[0]?.pixels;
    if (!piece) throw new Error('no shadow');
    // Light from the top, so the shadow shows under the bottom edge.
    expect(alphaAt(piece, 20, 33)).toBe(255);
    expect(alphaAt(piece, 20, 12)).toBe(0);
    expect(below[0]?.mode).toBe('multiply');
  });

  it('strokes outside, inside or across the edge', () => {
    const stroke = defaultEffect('stroke');
    const ring = (position: 'outside' | 'inside' | 'center'): Pixels => {
      const piece = renderEffects(square(), { stroke: { ...stroke, size: 3, position } }).above[0];
      if (!piece) throw new Error('no stroke');
      return piece.pixels;
    };
    const outside = ring('outside');
    expect(alphaAt(outside, 8, 20)).toBe(255);
    expect(alphaAt(outside, 11, 20)).toBe(0);
    const inside = ring('inside');
    expect(alphaAt(inside, 8, 20)).toBe(0);
    expect(alphaAt(inside, 11, 20)).toBe(255);
    expect(alphaAt(inside, 20, 20)).toBe(0);
    const center = ring('center');
    expect(alphaAt(center, 9, 20)).toBeGreaterThan(0);
    expect(alphaAt(center, 10, 20)).toBeGreaterThan(0);
  });

  it('keeps overlays and inner effects inside the shape', () => {
    const { above } = renderEffects(square(), {
      colorOverlay: defaultEffect('colorOverlay'),
      gradientOverlay: defaultEffect('gradientOverlay'),
      innerGlow: defaultEffect('innerGlow'),
      innerShadow: defaultEffect('innerShadow'),
    });
    expect(above).toHaveLength(4);
    for (const { pixels } of above) {
      expect(alphaAt(pixels, 5, 5)).toBe(0);
      expect(alphaAt(pixels, 35, 20)).toBe(0);
    }
    const [color, , glow] = above;
    if (!color || !glow) throw new Error('missing pieces');
    expect(alphaAt(color.pixels, 20, 20)).toBe(255);
    // An inner glow is strongest at the edge.
    const glowPixels = glow.pixels;
    expect(alphaAt(glowPixels, 10, 20)).toBeGreaterThan(alphaAt(glowPixels, 20, 20));
  });

  it('glows outward', () => {
    const { below } = renderEffects(square(), { outerGlow: defaultEffect('outerGlow') });
    const glow = below[0]?.pixels;
    if (!glow) throw new Error('no glow');
    expect(alphaAt(glow, 6, 20)).toBeGreaterThan(0);
    expect(alphaAt(glow, 6, 20)).toBeLessThan(alphaAt(glow, 9, 20));
  });

  it('lights one side of a bevel and shades the other', () => {
    const bevel = { ...defaultEffect('bevel'), angle: 90, altitude: 30, size: 4 };
    const { above } = renderEffects(square(), { bevel });
    const [light, dark] = above;
    if (!light || !dark) throw new Error('no bevel');
    // Light from the top: the top edge is highlighted, the bottom shaded.
    expect(alphaAt(light.pixels, 20, 11)).toBeGreaterThan(alphaAt(light.pixels, 20, 28));
    expect(alphaAt(dark.pixels, 20, 28)).toBeGreaterThan(alphaAt(dark.pixels, 20, 11));
    // An inner bevel stays inside.
    expect(alphaAt(light.pixels, 20, 5)).toBe(0);
    // The flat middle is left alone.
    expect(alphaAt(light.pixels, 20, 20)).toBe(0);
  });

  it('draws nothing for an empty shape', () => {
    const { below, above } = renderEffects(createMask(10, 10), {
      dropShadow: defaultEffect('dropShadow'),
      stroke: defaultEffect('stroke'),
    });
    for (const { pixels } of [...below, ...above]) {
      expect(pixels.data.every((v) => v === 0)).toBe(true);
    }
  });
});
