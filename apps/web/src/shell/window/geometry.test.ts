import { describe, expect, it } from 'vitest';

import { clampBounds, detectSnapZone, initialBounds, resizeBounds, snapBounds } from './geometry';

const area = { x: 0, y: 28, width: 1440, height: 800 };
const min = { width: 300, height: 200 };

describe('initialBounds', () => {
  it('centres the first window in the work area', () => {
    const bounds = initialBounds({ width: 800, height: 500 }, area, min, 0);
    expect(bounds.width).toBe(800);
    expect(bounds.x + bounds.width / 2).toBeCloseTo(720, -1);
    expect(bounds.y).toBeGreaterThanOrEqual(area.y);
  });

  it('cascades further windows', () => {
    const a = initialBounds({ width: 800, height: 500 }, area, min, 0);
    const b = initialBounds({ width: 800, height: 500 }, area, min, 1);
    expect(b.x - a.x).toBe(28);
    expect(b.y - a.y).toBe(28);
  });

  it('shrinks windows that do not fit on small screens', () => {
    const small = { x: 0, y: 28, width: 400, height: 600 };
    const bounds = initialBounds({ width: 800, height: 500 }, small, min, 0);
    expect(bounds.width).toBeLessThanOrEqual(400);
    expect(bounds.width).toBeGreaterThanOrEqual(300);
  });
});

describe('clampBounds', () => {
  it('keeps the title bar below the menu bar', () => {
    expect(clampBounds({ x: 10, y: -50, width: 400, height: 300 }, area).y).toBe(28);
  });

  it('keeps part of the window on screen horizontally', () => {
    expect(clampBounds({ x: -1000, y: 100, width: 400, height: 300 }, area).x).toBe(-304);
    expect(clampBounds({ x: 5000, y: 100, width: 400, height: 300 }, area).x).toBe(1344);
  });
});

describe('snapping', () => {
  it('detects edge zones', () => {
    const viewport = { width: 1440, height: 900 };
    expect(detectSnapZone({ x: 2, y: 400 }, viewport, 28)).toBe('left');
    expect(detectSnapZone({ x: 1439, y: 400 }, viewport, 28)).toBe('right');
    expect(detectSnapZone({ x: 700, y: 20 }, viewport, 28)).toBe('top');
    expect(detectSnapZone({ x: 700, y: 400 }, viewport, 28)).toBeNull();
  });

  it('computes half-screen bounds', () => {
    expect(snapBounds('left', area)).toEqual({ x: 0, y: 28, width: 720, height: 800 });
    expect(snapBounds('right', area)).toEqual({ x: 720, y: 28, width: 720, height: 800 });
    expect(snapBounds('top', area)).toEqual(area);
  });
});

describe('resizeBounds', () => {
  const start = { x: 100, y: 100, width: 500, height: 400 };

  it('grows from the bottom right corner', () => {
    expect(resizeBounds(start, 'se', 50, 30, min, area)).toEqual({
      x: 100,
      y: 100,
      width: 550,
      height: 430,
    });
  });

  it('moves the origin when resizing from the left', () => {
    expect(resizeBounds(start, 'w', 50, 0, min, area)).toEqual({
      x: 150,
      y: 100,
      width: 450,
      height: 400,
    });
  });

  it('respects the minimum size', () => {
    expect(resizeBounds(start, 'nw', 400, 400, min, area)).toEqual({
      x: 300,
      y: 300,
      width: 300,
      height: 200,
    });
  });

  it('never moves the top edge above the work area', () => {
    expect(resizeBounds(start, 'n', 0, -500, min, area).y).toBe(28);
  });
});
