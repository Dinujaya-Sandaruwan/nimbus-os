import { describe, expect, it } from 'vitest';

import { ProgressTally } from './protocol';

describe('ProgressTally', () => {
  it('sums the files seen so far and follows each one', () => {
    const tally = new ProgressTally();
    expect(tally.add({ status: 'progress', file: 'a', loaded: 5, total: 10 })).toEqual({ loaded: 5, total: 10 });
    expect(tally.add({ status: 'progress', file: 'b', loaded: 1, total: 100 })).toEqual({ loaded: 6, total: 110 });
    expect(tally.add({ status: 'progress', file: 'a', loaded: 10, total: 10 })).toEqual({ loaded: 11, total: 110 });
  });

  it('ignores other events and files of unknown size', () => {
    const tally = new ProgressTally();
    expect(tally.add({ status: 'initiate', file: 'a' })).toBeNull();
    expect(tally.add({ status: 'progress', file: 'a', loaded: 5 })).toBeNull();
  });
});
