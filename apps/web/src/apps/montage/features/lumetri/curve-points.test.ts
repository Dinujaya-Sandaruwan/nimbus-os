import { describe, expect, it } from 'vitest';

import { NEUTRAL } from '../../shared/effects/video/curves';
import { addPoint, canRemove, movePoint, removePoint } from './curve-points';

describe('Lumetri curve points', () => {
  it('adds a tone point in order and says where it went', () => {
    expect(addPoint([0, 0, 1, 1], 0.5, 0.7, 'tone')).toEqual({
      points: [0, 0, 0.5, 0.7, 1, 1],
      index: 1,
    });
    // Too close to another point: nothing is added.
    expect(addPoint([0, 0, 1, 1], 0.995, 0.5, 'tone').index).toBe(-1);
  });

  it('anchors a hue curve’s first point either side, wrapping round red', () => {
    const { points, index } = addPoint([], 0.02, 0.9, 'hue');
    expect(points).toHaveLength(6);
    expect(points[index * 2]).toBe(0.02);
    expect(points[index * 2 + 1]).toBe(0.9);
    expect(points.filter((v, i) => i % 2 === 1 && v === NEUTRAL)).toHaveLength(2);
    expect(points[4]).toBeCloseTo(0.02 - 1 / 12 + 1);
    // Luma vs Saturation doesn't wrap: the anchor below black is dropped.
    expect(addPoint([], 0.02, 0.9, 'level').points).toHaveLength(4);
  });

  it('keeps a moved point between its neighbours', () => {
    expect(movePoint([0, 0, 0.5, 0.5, 1, 1], 1, 1.2, -0.3)).toEqual([0, 0, 0.99, 0, 1, 1]);
    expect(movePoint([0, 0, 0.5, 0.5, 1, 1], 0, 0.2, 0.1)).toEqual([0.2, 0.1, 0.5, 0.5, 1, 1]);
  });

  it('removes points but keeps a tone curve’s ends', () => {
    expect(canRemove([0, 0, 0.5, 0.5, 1, 1], 0, 'tone')).toBe(false);
    expect(canRemove([0, 0, 0.5, 0.5, 1, 1], 1, 'tone')).toBe(true);
    expect(canRemove([0.2, 0.5], 0, 'hue')).toBe(true);
    expect(removePoint([0, 0, 0.5, 0.5, 1, 1], 1)).toEqual([0, 0, 1, 1]);
  });
});
