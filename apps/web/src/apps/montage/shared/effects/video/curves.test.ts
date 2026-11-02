import { describe, expect, it } from 'vitest';

import { curvesInUse, curveTable, hueCurve, NEUTRAL, TABLE_SIZE, toneCurve } from './curves';

describe('Lumetri curves', () => {
  it('passes through its points without overshooting them', () => {
    const curve = toneCurve([0, 0, 0.25, 0.4, 0.75, 0.8, 1, 1]);
    expect(curve(0.25)).toBeCloseTo(0.4);
    expect(curve(0.75)).toBeCloseTo(0.8);
    for (let x = 0; x <= 1; x += 0.01) {
      expect(curve(x + 0.01)).toBeGreaterThanOrEqual(curve(x) - 1e-9);
    }
    expect(toneCurve([])(0.3)).toBe(0.3);
    // Flat past the ends: a lifted black point lifts everything below it.
    expect(toneCurve([0.1, 0.2, 1, 1])(0)).toBeCloseTo(0.2);
  });

  it('wraps hue curves round from violet to red', () => {
    const curve = hueCurve([0, 0.9, 0.5, NEUTRAL]);
    expect(curve(0)).toBeCloseTo(0.9);
    expect(curve(1)).toBeCloseTo(0.9);
    expect(curve(0.98)).toBeGreaterThan(0.85);
    expect(curve(0.5)).toBeCloseTo(NEUTRAL);
    expect(hueCurve([])(0.3)).toBe(NEUTRAL);
  });

  it('bakes the curves into a table, reusing one for the same curves', () => {
    const v = { curveMaster: [0, 0, 0.5, 0.7, 1, 1], hueSat: [0.2, 0.1] };
    const table = curveTable(v);
    expect(table.length).toBe(TABLE_SIZE * 2 * 4);
    // Master in alpha of row 0, red straight.
    expect(table[128 * 4 + 3]).toBeGreaterThan(0.69);
    expect(table[128 * 4]).toBeCloseTo(128 / 255);
    // Hue vs Saturation in red of row 1: one point holds it there for every hue.
    expect(table[(TABLE_SIZE + 10) * 4]).toBeCloseTo(0.1);
    expect(table[(TABLE_SIZE + 10) * 4 + 1]).toBe(NEUTRAL);
    expect(curveTable({ ...v })).toBe(table);
  });

  it('knows when the curves leave the picture alone', () => {
    expect(curvesInUse({})).toBe(false);
    expect(curvesInUse({ curveRed: [0, 0, 1, 1], hueHue: [] })).toBe(false);
    expect(curvesInUse({ curveRed: [0, 0.1, 1, 1] })).toBe(true);
    expect(curvesInUse({ hueLuma: [0.3, NEUTRAL, 0.5, 0.6] })).toBe(true);
  });
});
