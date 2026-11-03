import { describe, expect, it } from 'vitest';

import { barRanges } from './Visualizer';

describe('barRanges', () => {
  const ranges = barRanges(1024, 48000, 48);

  it('makes one range for each bar, each holding at least one bin', () => {
    expect(ranges).toHaveLength(48);
    for (const [from, to] of ranges) expect(to).toBeGreaterThan(from);
  });

  it('gives high bars more bins than low ones', () => {
    const [lowFrom, lowTo] = ranges[0]!;
    const [highFrom, highTo] = ranges[47]!;
    expect(highTo - highFrom).toBeGreaterThan(lowTo - lowFrom);
  });

  it('stays within the analyser', () => {
    for (const [, to] of barRanges(64, 8000, 48)) expect(to).toBeLessThanOrEqual(64);
  });
});
