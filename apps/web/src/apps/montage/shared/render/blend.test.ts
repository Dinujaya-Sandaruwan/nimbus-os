import { describe, expect, it } from 'vitest';

import { BLEND_MODES, BLEND_SHADER, blendIndex } from './blend';

describe('blend modes', () => {
  it('numbers every mode the way the shader expects', () => {
    expect(blendIndex('normal')).toBe(0);
    expect(blendIndex('dissolve')).toBe(1);
    expect(blendIndex('overlay')).toBe(12);
    expect(blendIndex('luminosity')).toBe(26);
    expect(blendIndex('made-up')).toBe(0);
    expect(new Set(BLEND_MODES.map((m) => m.id)).size).toBe(BLEND_MODES.length);
    expect(BLEND_SHADER).toContain(`case ${String(BLEND_MODES.length - 1)}:`);
  });
});
