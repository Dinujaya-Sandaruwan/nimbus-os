import { describe, expect, it, vi } from 'vitest';

import { startFrameGovernor } from './governor';
import { tierSettings } from './quality';
import type { FrameCallback, Stage } from './stage';

/** A stage that only runs frame callbacks, at whatever frame time the test says. */
function fakeStage(tier: 'high' | 'low' = 'high') {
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
  startFrameGovernor(stage as unknown as Stage);
  return { setRatio, frames, callbacks, ratio: () => motion };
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

  it('never goes below the tier floor', () => {
    const { frames, ratio } = fakeStage('low');
    frames(200, 400);
    expect(ratio()).toBe(0.5);
  });
});
