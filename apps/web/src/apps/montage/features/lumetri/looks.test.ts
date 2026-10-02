import { describe, expect, it } from 'vitest';

import { decodeLut, lutName, sampleLut } from '../../shared/effects/video/cube';
import { builtInLooks } from './looks';

describe('built-in looks', () => {
  it('each has its own name and unpacks to a LUT', () => {
    const looks = builtInLooks();
    expect(new Set(looks.map((l) => l.name)).size).toBe(looks.length);
    for (const { name, look } of looks) {
      expect(lutName(look)).toBe(name);
      expect(decodeLut(look)?.size, name).toBe(17);
    }
    expect(builtInLooks()).toBe(looks);
  });

  it('grade as their names say', () => {
    const lut = (name: string) => {
      const found = decodeLut(builtInLooks().find((l) => l.name === name)?.look ?? '');
      if (!found) throw new Error(name);
      return found;
    };
    const [r, g, b] = sampleLut(lut('Black & White'), 0.8, 0.2, 0.4);
    expect(r).toBeCloseTo(g, 3);
    expect(g).toBeCloseTo(b, 3);
    const warm = sampleLut(lut('Warm Film'), 0.5, 0.5, 0.5);
    expect(warm[0]).toBeGreaterThan(warm[2]);
    const cool = sampleLut(lut('Cool Blue'), 0.5, 0.5, 0.5);
    expect(cool[2]).toBeGreaterThan(cool[0]);
    // Vintage Fade lifts black.
    expect(sampleLut(lut('Vintage Fade'), 0, 0, 0)[1]).toBeGreaterThan(0.05);
  });
});
