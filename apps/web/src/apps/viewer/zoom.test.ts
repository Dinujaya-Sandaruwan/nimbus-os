import { describe, expect, it } from 'vitest';

import {
  clampScale,
  fitScale,
  fitWidthScale,
  formatScale,
  rotatedSize,
  stepScale,
  zoomAround,
} from './zoom';

describe('zoom', () => {
  it('fits large content and never enlarges small content', () => {
    expect(fitScale({ width: 2048, height: 1024 }, { width: 1072, height: 600 })).toBeCloseTo(0.5);
    expect(fitScale({ width: 100, height: 100 }, { width: 800, height: 600 })).toBe(1);
  });

  it('fits a page to the width', () => {
    expect(fitWidthScale(600, 648)).toBeCloseTo(1);
  });

  it('steps through presets', () => {
    expect(stepScale(1, 1)).toBe(1.25);
    expect(stepScale(1, -1)).toBe(0.75);
    expect(stepScale(0.8, 1)).toBe(1);
    expect(stepScale(16, 1)).toBe(16);
    expect(stepScale(0.05, -1)).toBe(0.05);
  });

  it('clamps and formats', () => {
    expect(clampScale(100)).toBe(16);
    expect(clampScale(0)).toBe(0.05);
    expect(formatScale(0.666)).toBe('67%');
  });

  it('swaps sides for quarter turns', () => {
    expect(rotatedSize({ width: 4, height: 3 }, 90)).toEqual({ width: 3, height: 4 });
    expect(rotatedSize({ width: 4, height: 3 }, 180)).toEqual({ width: 4, height: 3 });
  });

  it('keeps the point under the pointer still', () => {
    // At 1×, content point (150, 120) is under the pointer; at 2× it moves to
    // (300, 240), so the scroll must grow by the same amount.
    expect(zoomAround({ left: 100, top: 100 }, { x: 50, y: 20 }, 1, 2)).toEqual({
      left: 250,
      top: 220,
    });
  });
});
