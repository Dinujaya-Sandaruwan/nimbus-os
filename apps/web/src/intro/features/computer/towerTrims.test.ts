import { Box3 } from 'three';
import { describe, expect, it } from 'vitest';

import { buildTrims } from './towerTrims';
import { D, H, W } from './towerSpec';

describe('the case trims', () => {
  it('stays on the case', () => {
    for (const { mesh } of buildTrims()) {
      const box = new Box3().setFromObject(mesh);
      expect(box.min.x).toBeGreaterThanOrEqual(-W / 2);
      expect(box.max.x).toBeLessThanOrEqual(W / 2);
      expect(box.min.y).toBeGreaterThanOrEqual(0);
      expect(box.max.y).toBeLessThanOrEqual(H);
      expect(box.min.z).toBeGreaterThanOrEqual(-D / 2);
      expect(box.max.z).toBeLessThanOrEqual(D / 2 + 0.002);
    }
  });

  it('gives each a place in the colour wave', () => {
    for (const { height } of buildTrims()) {
      expect(height).toBeGreaterThan(0);
      expect(height).toBeLessThanOrEqual(1);
    }
  });
});
