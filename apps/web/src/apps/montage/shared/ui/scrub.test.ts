import { describe, expect, it } from 'vitest';

import { clampValue, decimals, scrubStep } from './scrub';

describe('decimals', () => {
  it('shows as many places as the step has', () => {
    expect(decimals(1)).toBe(0);
    expect(decimals(0.1)).toBe(1);
    expect(decimals(0.01)).toBe(2);
    expect(decimals(0.001)).toBe(3);
  });

  it('shows one place without a step', () => {
    expect(decimals(undefined)).toBe(1);
  });
});

describe('scrubStep', () => {
  it('moves wide ranges a whole unit per pixel', () => {
    expect(scrubStep({ min: 0, max: 100, step: 0.1 })).toBe(1);
  });

  it('moves narrow ranges a hundredth of the range per pixel', () => {
    expect(scrubStep({ min: 0, max: 1, step: 0.001 })).toBeCloseTo(0.01);
  });
});

describe('clampValue', () => {
  it('keeps values within the hard limits', () => {
    expect(clampValue({ hardMin: 0, hardMax: 100 }, 140)).toBe(100);
    expect(clampValue({ hardMin: 0 }, -3)).toBe(0);
    expect(clampValue({}, -3)).toBe(-3);
  });
});
