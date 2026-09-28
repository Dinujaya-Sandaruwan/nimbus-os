import { describe, expect, it, vi } from 'vitest';

import { ProgramFeed, type FrameSample } from './program-feed';

const sample = (width: number): FrameSample => ({
  pixels: new Uint8ClampedArray(width * 4),
  width,
  height: 1,
});

describe('program feed', () => {
  it('hands listeners the latest frame, then each new one, until they leave', () => {
    const feed = new ProgramFeed();
    expect(feed.wanted).toBe(false);
    const first = sample(1);
    feed.publish(first);
    const listener = vi.fn();
    const leave = feed.subscribe(listener);
    expect(feed.wanted).toBe(true);
    expect(listener).toHaveBeenLastCalledWith(first);
    const second = sample(2);
    feed.publish(second);
    expect(listener).toHaveBeenLastCalledWith(second);
    feed.publish(null);
    expect(listener).toHaveBeenLastCalledWith(null);
    leave();
    expect(feed.wanted).toBe(false);
    feed.publish(sample(3));
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
