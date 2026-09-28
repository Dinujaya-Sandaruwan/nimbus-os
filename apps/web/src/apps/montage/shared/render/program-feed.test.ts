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
    const listener = vi.fn();
    feed.onRequest = () => {
      feed.publish(first);
    };
    const leave = feed.subscribe(listener);
    expect(feed.wanted).toBe(true);
    expect(listener).toHaveBeenLastCalledWith(first);
    const later = vi.fn();
    const leaveLater = feed.subscribe(later);
    expect(later).toHaveBeenLastCalledWith(first);
    leaveLater();
    const second = sample(2);
    feed.publish(second);
    expect(listener).toHaveBeenLastCalledWith(second);
    feed.publish(null);
    expect(listener).toHaveBeenLastCalledWith(null);
    leave();
    expect(feed.wanted).toBe(false);
    feed.publish(sample(3));
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('forgets a frame shown while nobody listened', () => {
    const feed = new ProgramFeed();
    feed.publish(sample(1));
    const listener = vi.fn();
    feed.subscribe(listener);
    expect(listener).toHaveBeenLastCalledWith(null);
  });
});
