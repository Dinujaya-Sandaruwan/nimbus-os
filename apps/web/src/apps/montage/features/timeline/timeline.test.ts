import { describe, expect, it } from 'vitest';

import { createSequence } from '../../shared/model/create';
import { frameAtX, rulerSteps, xOfFrame, zoomAround } from './geometry';
import { snapDelta, snapTargets } from './snap';

describe('geometry', () => {
  it('maps frames and pixels both ways', () => {
    const view = { zoom: 2, scroll: 100 };
    expect(xOfFrame(60, view)).toBe(20);
    expect(frameAtX(20, view)).toBe(60);
    expect(frameAtX(-500, view)).toBe(0);
  });

  it('zooms keeping the anchor in place', () => {
    const view = { zoom: 2, scroll: 100 };
    const zoomed = zoomAround(view, 2, 50);
    expect(xOfFrame(75, zoomed)).toBeCloseTo(50);
  });

  it('spaces ruler labels in frames or whole seconds', () => {
    const rate = { num: 30, den: 1 };
    expect(rulerSteps(20, rate)).toEqual({ major: 5, minor: 1 });
    expect(rulerSteps(2, rate).major).toBe(60);
    expect(rulerSteps(0.01, rate).major).toBe(9000);
  });
});

describe('snapping', () => {
  it('snaps the nearest edge to the nearest target', () => {
    expect(snapDelta([10, 40], 18, [0, 30, 60], 3)).toEqual({ delta: 20, at: 30 });
    expect(snapDelta([10, 40], 10, [0, 30, 60], 3)).toEqual({ delta: 10, at: null });
  });

  it('snaps to the playhead, markers and marks but not the dragged clips', () => {
    const sequence = { ...createSequence('S'), inPoint: 12, markers: [] };
    expect(snapTargets(sequence, 50, new Set())).toEqual([0, 12, 50]);
  });
});
