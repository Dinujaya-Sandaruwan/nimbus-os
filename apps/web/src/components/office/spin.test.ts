import { describe, expect, it } from 'vitest';

import { spinStep } from './spin';

describe('spin boxes', () => {
  it('step to the next multiple of the step either way', () => {
    expect(spinStep(0, 6, 1)).toBe(6);
    expect(spinStep(4, 6, 1)).toBe(6);
    expect(spinStep(6, 6, -1)).toBe(0);
    expect(spinStep(4, 6, -1)).toBe(0);
    expect(spinStep(0, 6, -1)).toBe(-6);
  });

  it('keep float noise out of fractional steps', () => {
    expect(spinStep(0.3, 0.1, 1)).toBe(0.4);
    expect(spinStep(21.6, 7.2, 1)).toBe(28.8);
    expect(spinStep(1.08, 0.5, 1)).toBe(1.5);
  });
});
