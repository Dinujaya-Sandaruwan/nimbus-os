import { describe, expect, it, vi } from 'vitest';

import { startFrameGovernor } from './governor';
import { tierSettings } from './quality';
import type { FrameCallback, Stage } from './stage';

/** A stage that only runs frame callbacks, at whatever frame time the test says. */
function fakeStage(
  tier: 'high' | 'low' = 'high',
  onSlow?: (median: number) => void,
  onSettled?: () => void,
) {
  const callbacks = new Set<FrameCallback>();
  const quality = tierSettings(tier, 2, 16);
  let motion = quality.pixelRatio;
  const setRatio = vi.fn((ratio: number) => {
    motion = ratio;
  });
  const stage = {
    quality,
    get motionPixelRatio() {
      return motion;
    },
    setMotionPixelRatio: setRatio,
    onFrame(callback: FrameCallback) {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
  };
  /** Draws `count` frames back to back, each `ms` long; returns whether any asked for more. */
  const frames = (count: number, ms: number): boolean => {
    let busy = false;
    for (let i = 0; i < count; i++) {
      for (const callback of callbacks) {
        if (callback(ms / 1000, 0, { continuous: true }) === true) busy = true;
      }
    }
    return busy;
  };
  startFrameGovernor(stage as unknown as Stage, { onSlow, onSettled });
  return { setRatio, frames, callbacks, stage, ratio: () => motion };
}

describe('startFrameGovernor', () => {
  it('goes straight to the ratio a far too slow median suggests', () => {
    const { setRatio, frames, ratio } = fakeStage();
    frames(40, 90);
    // At pr 2, 90 ms frames want about a quarter of the pixels: pr 1, the floor.
    expect(ratio()).toBe(1);
    expect(setRatio).toHaveBeenCalledTimes(1);
  });

  it('steps at least once, and settles when frames are fast enough', () => {
    const { setRatio, frames, callbacks, ratio } = fakeStage();
    frames(20 + 90, 24);
    expect(ratio()).toBe(1.75);
    frames(10 + 90, 16);
    expect(ratio()).toBe(1.75);
    expect(setRatio).toHaveBeenCalledTimes(1);
    expect(callbacks.size).toBe(0);
  });

  it('says when it has settled, and not before', () => {
    const settled = vi.fn();
    const { frames } = fakeStage('high', undefined, settled);
    frames(20 + 89, 16);
    expect(settled).not.toHaveBeenCalled();
    frames(1, 16);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('never raises a ratio the room lowered while it was looking', () => {
    const { setRatio, frames, ratio, stage } = fakeStage();
    frames(20, 45);
    stage.setMotionPixelRatio(1.25);
    setRatio.mockClear();
    // From 2 these frames would suggest 1.5.
    frames(20, 45);
    expect(ratio()).toBe(1);
    expect(setRatio).toHaveBeenCalledWith(1);
  });

  it('never goes below the tier floor', () => {
    const { frames, ratio } = fakeStage('low');
    frames(200, 400);
    expect(ratio()).toBe(0.5);
  });

  it('reports a tier too slow even at its floor, as it settles', () => {
    const onSlow = vi.fn();
    const { frames, callbacks } = fakeStage('low', onSlow);
    frames(200, 200);
    expect(frames(1, 200)).toBe(false);
    expect(onSlow).toHaveBeenCalledWith(200);
    // It stays to watch the visitor's moves, without drawing any frames itself.
    expect(callbacks.size).toBe(1);
  });

  it('keeps watching moves once settled, a few seconds of them at a time', () => {
    const onSlow = vi.fn();
    const { frames, ratio } = fakeStage('high', onSlow);
    frames(20 + 90, 16);
    expect(onSlow).not.toHaveBeenCalled();
    // Slow moves later: first the ratio goes down to its floor...
    expect(frames(40, 70)).toBe(false);
    expect(ratio()).toBe(1.25);
    frames(40, 70);
    expect(ratio()).toBe(1);
    expect(onSlow).not.toHaveBeenCalled();
    // ...then the tier is reported, once per 2.5 s of frames.
    frames(36, 70);
    expect(onSlow).toHaveBeenCalledTimes(1);
    frames(10, 70);
    expect(onSlow).toHaveBeenCalledTimes(1);
  });
});
