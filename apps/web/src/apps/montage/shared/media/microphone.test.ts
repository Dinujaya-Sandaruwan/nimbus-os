import { describe, expect, it } from 'vitest';

import { joinBlocks } from './microphone';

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
