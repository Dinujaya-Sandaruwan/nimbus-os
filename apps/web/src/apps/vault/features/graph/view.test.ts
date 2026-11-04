import { describe, expect, it } from 'vitest';

import {
  approach,
  fitted,
  insetsFrom,
  MAX_SCALE,
  MIN_SCALE,
  stepView,
  wheelFactor,
  zoomedAt,
} from './view';

describe('insetsFrom', () => {
  it('takes each box from the side that costs the window least', () => {
    const bar = { left: 10, right: 230, top: 10, bottom: 50 };
    const key = { left: 8, right: 90, top: 300, bottom: 660 };
    const count = { left: 10, right: 90, top: 670, bottom: 690 };
    expect(insetsFrom([bar, key, count], 640, 700)).toEqual({
      left: 90,
      right: 0,
      top: 50,
      bottom: 30,
    });
  });
});

describe('fitted', () => {
  it('keeps what it fits out from under whatever is over the graph', () => {
    const points = [
      { x: -500, y: -500 },
      { x: 500, y: 500 },
    ];
    const insets = { left: 100, right: 0, top: 60, bottom: 30 };
    const view = fitted(points, 800, 800, insets);
    if (!view) throw new Error('nothing fitted');
    const leftmost = 400 + view.x - 500 * view.scale;
    const topmost = 400 + view.y - 500 * view.scale;
    const rightmost = 400 + view.x + 500 * view.scale;
    expect(leftmost).toBeGreaterThanOrEqual(116);
    expect(topmost).toBeGreaterThanOrEqual(76);
    expect(rightmost).toBeLessThanOrEqual(752);
  });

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

describe('stepView', () => {
  it('glides to the target and lands on it exactly', () => {
    const target = { x: 100, y: -40, scale: 2 };
    let view = { x: 0, y: 0, scale: 1 };
    view = stepView(view, target, 16);
    expect(view.scale).toBeGreaterThan(1);
    expect(view.scale).toBeLessThan(2);
    for (let frame = 0; frame < 90; frame++) view = stepView(view, target, 16);
    expect(view).toBe(target);
  });

  it('keeps what is under the pointer still on the way', () => {
    const start = { x: 10, y: 20, scale: 1 };
    const target = zoomedAt(start, 200, 100, 3);
    const world = (200 - start.x) / start.scale;
    const middle = stepView(start, target, 30);
    expect((200 - middle.x) / middle.scale).toBeCloseTo(world);
  });
});

describe('wheelFactor', () => {
  it('zooms in going up and out going down', () => {
    expect(wheelFactor({ deltaY: -100, deltaMode: 0, ctrlKey: false })).toBeGreaterThan(1);
    expect(wheelFactor({ deltaY: 100, deltaMode: 0, ctrlKey: false })).toBeLessThan(1);
  });

  it('makes a pinch and a wheel that counts in lines feel as big as a wheel in pixels', () => {
    const pixels = wheelFactor({ deltaY: 100, deltaMode: 0, ctrlKey: false });
    expect(wheelFactor({ deltaY: 100 / 16, deltaMode: 1, ctrlKey: false })).toBeCloseTo(pixels);
    expect(wheelFactor({ deltaY: 15, deltaMode: 0, ctrlKey: true })).toBeCloseTo(pixels);
  });
});
