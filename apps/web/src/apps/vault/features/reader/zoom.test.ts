import { describe, expect, it } from 'vitest';

import { FITTED, MOST_ZOOM, moved, wheelFactor, zoomAround } from './zoom';

const room = { picture: { width: 400, height: 300 }, box: { width: 800, height: 600 } };
const middle = { x: 0, y: 0 };

describe('zoomAround', () => {
  it('stays in the middle when zoomed about the middle', () => {
    expect(zoomAround(FITTED, 2, middle, room)).toEqual({ scale: 2, x: 0, y: 0 });
  });

  it('keeps the point under the mouse still', () => {
    const point = { x: 100, y: 50 };
    const zoom = zoomAround(FITTED, 4, point, room);
    expect(zoom.scale).toBe(4);
    // What was at 100 from the middle is at 400 from it once zoomed, less the move.
    expect(100 * zoom.scale + zoom.x).toBe(point.x);
    expect(50 * zoom.scale + zoom.y).toBe(point.y);
  });

  it('goes no smaller than fitted and no larger than the most', () => {
    expect(zoomAround(FITTED, 0.5, middle, room).scale).toBe(1);
    expect(zoomAround(FITTED, 100, middle, room).scale).toBe(MOST_ZOOM);
  });

  it('comes back to the middle when zoomed out to fitted', () => {
    const zoom = zoomAround(FITTED, 4, { x: 100, y: 50 }, room);
    expect(zoomAround(zoom, 1 / 4, { x: 100, y: 50 }, room)).toEqual(FITTED);
  });
});

describe('moved', () => {
  it('doesn’t move a picture that fits the room', () => {
    const zoom = { scale: 1.5, x: 0, y: 0 };
    expect(moved(zoom, 50, 50, room)).toEqual(zoom);
  });

  it('stops where the picture’s edge meets the room’s', () => {
    expect(moved({ scale: 4, x: 0, y: 0 }, 5000, -5000, room)).toEqual({
      scale: 4,
      x: 400,
      y: -300,
    });
  });
});

describe('wheelFactor', () => {
  it('zooms in going up and out going down', () => {
    expect(wheelFactor(-100, 0, false)).toBeGreaterThan(1);
    expect(wheelFactor(100, 0, false)).toBeLessThan(1);
  });

  it('counts a small pinch, and a wheel that moves by lines, for more', () => {
    expect(wheelFactor(-10, 0, true)).toBeGreaterThan(wheelFactor(-10, 0, false));
    expect(wheelFactor(-3, 1, false)).toBeGreaterThan(wheelFactor(-3, 0, false));
  });
});
