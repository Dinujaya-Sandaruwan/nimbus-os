import { describe, expect, it } from 'vitest';

import { joinBlocks, lastSeconds } from './microphone';

describe('joinBlocks', () => {
  it('joins recorded blocks channel by channel, filling a mono block into both', () => {
    const channels = joinBlocks([
      [Float32Array.from([1, 2]), Float32Array.from([3, 4])],
      [Float32Array.from([5])],
    ]);
    expect(channels.map((c) => Array.from(c))).toEqual([
      [1, 2, 5],
      [3, 4, 5],
    ]);
    expect(joinBlocks([]).map((c) => c.length)).toEqual([0]);
  });
});

describe('lastSeconds', () => {
  const take = {
    channels: [Float32Array.from([1, 2, 3, 4]), Float32Array.from([5, 6, 7, 8])],
    sampleRate: 2,
  };

  it('cuts the head so the take lasts as long as it was kept for', () => {
    const cut = lastSeconds(take, 1);
    expect(cut.channels.map((c) => Array.from(c))).toEqual([
      [3, 4],
      [7, 8],
    ]);
    expect(cut.sampleRate).toBe(2);
  });

  it('leaves a take that is already short enough', () => {
    expect(lastSeconds(take, 5)).toBe(take);
  });
});
