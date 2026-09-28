import { describe, expect, it } from 'vitest';

import { newEffect, valuesAt } from '../registry';
import { hueOf, lumetriUniforms } from './lumetri';

const context = { width: 1920, height: 1080, sequenceWidth: 1920, sequenceHeight: 1080 };

function uniforms(changes: Record<string, unknown> = {}) {
  const effect = newEffect('lumetri', context);
  if (!effect) throw new Error('no Lumetri');
  return lumetriUniforms({ ...valuesAt(effect, 0, context), ...changes } as never, 16 / 9);
}

describe('Lumetri Color', () => {
  it('leaves the picture alone at its defaults', () => {
    const u = uniforms();
    expect(u.u_balance.map((b) => Math.round(b * 1000) / 1000)).toEqual([1, 1, 1]);
    expect(u).toMatchObject({
      u_exposure: 1,
      u_contrast: 1,
      u_highlights: 0,
      u_shadows: 0,
      u_white: 1,
      u_black: -0,
      u_saturation: 1,
      u_vibrance: 0,
      u_faded: 0,
      u_sharpen: 0,
      u_shadowTint: [0, 0, 0],
      u_wheelMids: [0, 0, 0],
      u_wheelLevels: [0, 0, 0],
      u_hsl: false,
      u_vignette: 0,
    });
  });

  it('warms without brightening, and counts exposure in stops', () => {
    const [r = 0, g = 0, b = 0] = uniforms({ temperature: 100 }).u_balance;
    expect(r).toBeGreaterThan(1);
    expect(b).toBeLessThan(1);
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeCloseTo(1);
    expect(uniforms({ exposure: 2 }).u_exposure).toBe(4);
  });

  it('tints only with colours that lean away from grey', () => {
    expect(uniforms({ shadowColor: [0.5, 0.5, 0.5] }).u_wheelShadows).toEqual([0, 0, 0]);
    const [r, , b] = uniforms({ shadowColor: [0, 0, 1] }).u_wheelShadows;
    expect(b).toBeGreaterThan(0);
    expect(r).toBeLessThan(0);
  });

  it('keys HSL Secondary on the key colour’s hue', () => {
    expect(hueOf([1, 0, 0])).toBe(0);
    expect(hueOf([0, 1, 0])).toBeCloseTo(1 / 3);
    expect(hueOf([0, 0, 1])).toBeCloseTo(2 / 3);
    expect(uniforms({ hsl: true, hslKey: [0, 1, 0] })).toMatchObject({ u_hsl: true });
  });
});
