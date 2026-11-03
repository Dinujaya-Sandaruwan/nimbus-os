import { describe, expect, it } from 'vitest';

import { advanceGenie, GENIE_MINIMISE_MS, GENIE_RESTORE_MS } from './genie';

describe('the genie effect', () => {
  it('runs slowly enough to follow, a little quicker on the way back', () => {
    expect(GENIE_MINIMISE_MS).toBeGreaterThanOrEqual(800);
    expect(GENIE_RESTORE_MS).toBeGreaterThanOrEqual(700);
    expect(GENIE_RESTORE_MS).toBeLessThan(GENIE_MINIMISE_MS);
  });

  it('moves on by the time between frames', () => {
    expect(advanceGenie(100, 16)).toBe(116);
  });

  it('does not skip ahead over a slow frame', () => {
    expect(advanceGenie(100, 400)).toBeLessThan(150);
  });
});
