import { describe, expect, it } from 'vitest';

import { BOARD_GLOW, D, H } from './towerSpec';

describe('the light on the motherboard', () => {
  it('stays inside the case, so none shows past the roof or the back panel', () => {
    expect(BOARD_GLOW.y + BOARD_GLOW.radiusY).toBeLessThan(H);
    expect(BOARD_GLOW.z - BOARD_GLOW.radiusZ).toBeGreaterThan(-D / 2);
    expect(BOARD_GLOW.z + BOARD_GLOW.radiusZ).toBeLessThan(D / 2);
  });
});
