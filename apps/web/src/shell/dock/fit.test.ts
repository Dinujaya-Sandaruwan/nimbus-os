import { describe, expect, it } from 'vitest';

import { fitDock } from './fit';

const dock = { size: 52, magnifiedSize: 84 };

describe('fitting the dock to the screen', () => {
  it('leaves the chosen size alone when there is room', () => {
    expect(fitDock({ ...dock, count: 8, room: 1264 })).toEqual(dock);
    expect(fitDock({ ...dock, count: 17, room: 1424 })).toEqual(dock);
  });

  it('shrinks the icons until a full dock fits a small window', () => {
    const fit = fitDock({ ...dock, count: 17, room: 1008 });
    expect(fit.size).toBeLessThan(52);
    expect(fit.size).toBeGreaterThan(40);
  });

  it('keeps magnification in proportion', () => {
    const fit = fitDock({ ...dock, count: 17, room: 760 });
    expect(fit.size).toBeLessThan(40);
    expect(fit.magnifiedSize / fit.size).toBeCloseTo(84 / 52, 1);
  });

  it('never grows past the chosen size or the flat size without magnification', () => {
    expect(fitDock({ size: 40, magnifiedSize: 40, count: 3, room: 2000 })).toEqual({
      size: 40,
      magnifiedSize: 40,
    });
  });

  it('allows more icons when magnification is off', () => {
    const flat = fitDock({ size: 52, magnifiedSize: 52, count: 17, room: 1008 });
    const magnified = fitDock({ ...dock, count: 17, room: 1008 });
    expect(flat.size).toBeGreaterThan(magnified.size);
  });

  it('stops at a size that can still be recognised', () => {
    expect(fitDock({ ...dock, count: 40, room: 300 }).size).toBe(24);
  });
});
