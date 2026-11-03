import { describe, expect, it } from 'vitest';

import { approach, fitted, MAX_SCALE, MIN_SCALE, zoomedAt } from './view';

describe('fitted', () => {
  it('centres the points and zooms them to the window', () => {
    const view = fitted(
      [
        { x: 0, y: 0 },
        { x: 400, y: 100 },
      ],
      496,
      496,
    );
    expect(view).toEqual({ scale: 1, x: -200, y: -50 });
  });

  it('doesn’t blow a lone note up to fill the window', () => {
    expect(fitted([{ x: 5, y: 5 }], 1000, 1000)?.scale).toBe(1.6);
  });

  it('has nothing to say about no points', () => {
    expect(fitted([], 100, 100)).toBeNull();
  });
});

describe('zoomedAt', () => {
  it('keeps the point under the pointer still', () => {
    const before = { x: 30, y: -10, scale: 1 };
    const after = zoomedAt(before, 100, 50, 2);
    const worldBefore = (100 - before.x) / before.scale;
    const worldAfter = (100 - after.x) / after.scale;
    expect(worldAfter).toBeCloseTo(worldBefore);
    expect(after.scale).toBe(2);
  });

  it('stops at the limits', () => {
    const view = { x: 0, y: 0, scale: 1 };
    expect(zoomedAt(view, 0, 0, 1000).scale).toBe(MAX_SCALE);
    expect(zoomedAt(view, 0, 0, 0.001).scale).toBe(MIN_SCALE);
  });
});

describe('approach', () => {
  it('moves part of the way each frame and lands exactly', () => {
    let value = 0;
    value = approach(value, 1, 16);
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(1);
    for (let frame = 0; frame < 30; frame++) value = approach(value, 1, 16);
    expect(value).toBe(1);
  });
});
