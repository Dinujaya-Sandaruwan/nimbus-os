import { describe, expect, it } from 'vitest';

import { resizeBox, snapBox, snapTargets } from './guides';

describe('smart guides', () => {
  it('snaps a box to another box and the slide centre', () => {
    const targets = snapTargets([{ x: 100, y: 100, w: 50, h: 50 }], { w: 960, h: 540 });
    const snap = snapBox({ x: 102, y: 300, w: 40, h: 40 }, targets, 5);
    expect(snap.dx).toBe(-2);
    expect(snap.guides.some((guide) => guide.axis === 'x' && guide.at === 100)).toBe(true);
    const centred = snapBox({ x: 458, y: 248, w: 40, h: 40 }, targets, 5);
    expect(centred.dx).toBe(2);
    expect(centred.dy).toBe(2);
  });

  it('leaves a box alone when nothing is near', () => {
    const targets = snapTargets([], { w: 960, h: 540 });
    expect(snapBox({ x: 200, y: 200, w: 40, h: 40 }, targets, 5).dx).toBe(0);
  });
});

describe('resizing', () => {
  const box = { x: 100, y: 100, w: 100, h: 50, rot: 0 };

  it('keeps the opposite corner still', () => {
    expect(resizeBox(box, 1, 1, { x: 300, y: 250 }, false, false)).toEqual({
      x: 100,
      y: 100,
      w: 200,
      h: 150,
    });
    expect(resizeBox(box, -1, 0, { x: 50, y: 0 }, false, false)).toEqual({
      x: 50,
      y: 100,
      w: 150,
      h: 50,
    });
  });

  it('keeps the shape when asked', () => {
    const out = resizeBox(box, 1, 1, { x: 300, y: 110 }, true, false);
    expect(out.w / out.h).toBeCloseTo(2);
  });

  it('keeps the opposite handle still when turned', () => {
    const turned = { ...box, rot: 90 };
    const out = resizeBox(turned, 1, 0, { x: 150, y: 250 }, false, false);
    // Turned a quarter, the right handle points down, and the top of the turned box stays.
    expect(out.w).toBeCloseTo(175);
    expect(out.x + out.w / 2).toBeCloseTo(150);
    expect(out.y + out.h / 2).toBeCloseTo(162.5);
  });
});
