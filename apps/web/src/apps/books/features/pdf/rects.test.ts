import { describe, expect, it } from 'vitest';

import { containsPoint, mergeLines, rotateRect, type Rect } from './rects';

const close = (a: Rect, b: Rect) => {
  a.forEach((value, index) => {
    expect(value).toBeCloseTo(b[index] ?? NaN);
  });
};

describe('rotateRect', () => {
  const rect: Rect = [0.1, 0.2, 0.3, 0.1];

  it('leaves an upright page alone', () => {
    expect(rotateRect(rect, 0)).toEqual(rect);
  });

  it('turns clockwise', () => {
    close(rotateRect(rect, 90), [0.7, 0.1, 0.1, 0.3]);
    close(rotateRect(rect, 180), [0.6, 0.7, 0.3, 0.1]);
    close(rotateRect(rect, 270), [0.2, 0.6, 0.1, 0.3]);
  });

  it('comes back after turning the rest of the way', () => {
    close(rotateRect(rotateRect(rect, 90), 270), rect);
    close(rotateRect(rotateRect(rect, 180), 180), rect);
  });
});

describe('mergeLines', () => {
  it('joins neighbours on a line and keeps lines apart', () => {
    const merged = mergeLines([
      [0.1, 0.1, 0.2, 0.02],
      [0.3, 0.101, 0.2, 0.02],
      [0.1, 0.15, 0.2, 0.02],
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.[2]).toBeCloseTo(0.4);
  });

  it('keeps columns apart', () => {
    expect(
      mergeLines([
        [0.1, 0.1, 0.2, 0.02],
        [0.6, 0.1, 0.2, 0.02],
      ]),
    ).toHaveLength(2);
  });
});

it('finds a point in a rectangle', () => {
  expect(containsPoint([0.1, 0.1, 0.2, 0.2], 0.2, 0.2)).toBe(true);
  expect(containsPoint([0.1, 0.1, 0.2, 0.2], 0.5, 0.2)).toBe(false);
});
