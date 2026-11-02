import { describe, expect, it } from 'vitest';

import {
  crossingValue,
  minorTicks,
  niceStep,
  scaleFraction,
  scaleTicks,
  valueAxisScale,
} from './axisScale';

const bounds = (min: number, max: number, options = {}) => {
  const { min: low, max: high, majorUnit } = valueAxisScale(min, max, options);
  return [low, high, majorUnit];
};

describe('valueAxisScale', () => {
  it('starts at zero and leaves 5% headroom rounded to a major unit', () => {
    expect(bounds(10, 50)).toEqual([0, 60, 10]);
    expect(bounds(10, 100)).toEqual([0, 120, 20]);
    expect(bounds(120, 980)).toEqual([0, 1200, 200]);
    expect(bounds(3, 30)).toEqual([0, 35, 5]);
  });

  it('lifts the minimum off zero when the data spreads less than a sixth of its top', () => {
    expect(bounds(100, 110)).toEqual([94, 112, 2]);
    expect(bounds(1000, 1050)).toEqual([970, 1060, 10]);
  });

  it('mirrors for negative data and pads both ends across zero', () => {
    expect(bounds(-50, -10)).toEqual([-60, 0, 10]);
    expect(bounds(-50, 50)).toEqual([-60, 60, 20]);
  });

  it('scales a single value from zero', () => {
    expect(bounds(5, 5)).toEqual([0, 6, 1]);
    expect(bounds(-5, -5)).toEqual([-6, 0, 1]);
    expect(bounds(0, 0)).toEqual([0, 1.2, 0.2]);
  });

  it('keeps fixed bounds and fits the rest around them', () => {
    expect(bounds(10, 50, { min: 5 })).toEqual([5, 55, 5]);
    expect(bounds(10, 50, { max: 100, majorUnit: 25 })).toEqual([0, 100, 25]);
  });

  it('fits fewer intervals on a short axis', () => {
    expect(bounds(0, 100, { length: 60 })).toEqual([0, 150, 50]);
  });

  it('runs a 100% stacked axis from 0% to 100%', () => {
    expect(bounds(0.2, 1, { percent: true, length: 200 })).toEqual([0, 1, 0.1]);
    expect(bounds(-0.4, 1, { percent: true, length: 200 })).toEqual([-1, 1, 0.2]);
  });

  it('runs a logarithmic axis between powers of its base', () => {
    const scale = valueAxisScale(3, 2000, { logBase: 10 });
    expect([scale.min, scale.max, scale.majorUnit]).toEqual([1, 10000, 10]);
    expect(scaleTicks(scale)).toEqual([1, 10, 100, 1000, 10000]);
    expect(scaleFraction(scale, 100)).toBeCloseTo(0.5);
    expect(minorTicks({ ...scale, max: 10 })).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe('axis helpers', () => {
  it('pick nice steps', () => {
    expect(niceStep(0.13)).toBe(0.2);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(1)).toBe(1);
  });

  it('lay ticks without binary noise', () => {
    expect(scaleTicks({ min: 0, max: 0.3, majorUnit: 0.1, minorUnit: 0.02 })).toEqual([
      0, 0.1, 0.2, 0.3,
    ]);
  });

  it('cross at zero inside the scale, else at the nearer end', () => {
    const scale = { min: 94, max: 112, majorUnit: 2, minorUnit: 0.4 };
    expect(crossingValue(scale)).toBe(94);
    expect(crossingValue({ ...scale, min: -10 })).toBe(0);
    expect(crossingValue(scale, 'max')).toBe(112);
    expect(crossingValue(scale, 100)).toBe(100);
  });
});
