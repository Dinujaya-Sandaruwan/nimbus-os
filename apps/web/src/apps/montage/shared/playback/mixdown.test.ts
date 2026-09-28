import { describe, expect, it } from 'vitest';

import { mixdownChunks } from './mixdown';

describe('mixdown chunks', () => {
  it('covers the range on whole samples, with no gap or overlap', () => {
    const chunks = mixdownChunks(1, 71.5, 100, 30, 2);
    expect(chunks.map((c) => [c.start, c.length])).toEqual([
      [1, 3000],
      [31, 3000],
      [61, 1050],
    ]);
    const total = chunks.reduce((sum, c) => sum + c.length, 0);
    expect(total).toBe(7050);
  });

  it('renders a preroll before each chunk, but never before the sequence starts', () => {
    const chunks = mixdownChunks(1, 40, 100, 30, 2);
    expect(chunks[0]).toMatchObject({ base: 0, skip: 100 });
    expect(chunks[1]).toMatchObject({ base: 29, skip: 200 });
  });

  it('has nothing to render for an empty range', () => {
    expect(mixdownChunks(5, 5, 48000)).toEqual([]);
  });
});
