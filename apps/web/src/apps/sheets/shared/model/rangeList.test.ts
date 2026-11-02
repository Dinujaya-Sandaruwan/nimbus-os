import { describe, expect, it } from 'vitest';

import { MAX_ROWS } from './address';
import {
  boundsOf,
  formatRangeList,
  formatSqref,
  parseRangeList,
  parseSqref,
  rangesContain,
  subtractRange,
  subtractRanges,
} from './rangeList';

const r = (top: number, left: number, bottom: number, right: number) => ({
  top,
  left,
  bottom,
  right,
});

describe('range lists', () => {
  it('read and write sqref', () => {
    expect(parseSqref('A1:B5 D2  $C$3')).toEqual([r(0, 0, 4, 1), r(1, 3, 1, 3), r(2, 2, 2, 2)]);
    expect(parseSqref('A:A')).toEqual([r(0, 0, MAX_ROWS - 1, 0)]);
    expect(parseSqref('nonsense B2')).toEqual([r(1, 1, 1, 1)]);
    expect(parseSqref(null)).toEqual([]);
    expect(formatSqref([r(0, 0, 4, 1), r(1, 3, 1, 3)])).toBe('A1:B5 D2');
  });

  it('read and write the dialogs’ boxes', () => {
    expect(formatRangeList([r(0, 0, 4, 1), r(1, 3, 1, 3)])).toBe('=$A$1:$B$5,$D$2');
    expect(parseRangeList('=$A$1:$B$5,$D$2')).toEqual([r(0, 0, 4, 1), r(1, 3, 1, 3)]);
    expect(parseRangeList('a1 c3')).toEqual([r(0, 0, 0, 0), r(2, 2, 2, 2)]);
    expect(parseRangeList('=A1,Sheet')).toBeUndefined();
    expect(parseRangeList('=')).toBeUndefined();
  });

  it('take cells out of ranges', () => {
    expect(subtractRange(r(0, 0, 9, 9), r(20, 20, 21, 21))).toEqual([r(0, 0, 9, 9)]);
    expect(subtractRange(r(0, 0, 9, 9), r(0, 0, 9, 9))).toEqual([]);
    expect(subtractRange(r(0, 0, 9, 9), r(3, 3, 5, 5))).toEqual([
      r(0, 0, 2, 9),
      r(6, 0, 9, 9),
      r(3, 0, 5, 2),
      r(3, 6, 5, 9),
    ]);
    expect(subtractRanges([r(0, 0, 9, 0)], [r(0, 0, 4, 0), r(9, 0, 9, 0)])).toEqual([
      r(5, 0, 8, 0),
    ]);
  });

  it('find cells and bounds', () => {
    expect(rangesContain([r(0, 0, 1, 1), r(5, 5, 5, 5)], 5, 5)).toBe(true);
    expect(rangesContain([r(0, 0, 1, 1)], 2, 0)).toBe(false);
    expect(boundsOf([r(2, 3, 4, 4), r(0, 5, 1, 6)])).toEqual(r(0, 3, 4, 6));
    expect(boundsOf([])).toBeUndefined();
  });
});
