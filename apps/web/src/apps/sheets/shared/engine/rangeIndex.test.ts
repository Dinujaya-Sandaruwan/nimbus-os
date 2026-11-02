import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS, type RangeRef } from '../model/address';

import { extractDeps } from './deps';
import { parseFormula } from './parser';
import { RangeIndex } from './rangeIndex';

function readersAt(index: RangeIndex, row: number, col: number): number[] {
  const found: number[] = [];
  index.forEachContaining(row, col, (entry) => found.push(...entry.readers));
  return found.sort((a, b) => a - b);
}

describe('RangeIndex', () => {
  it('finds the ranges containing a cell, of any size', () => {
    const index = new RangeIndex();
    const ranges: RangeRef[] = [
      { top: 0, left: 0, bottom: 1, right: 1 },
      { top: 0, left: 0, bottom: MAX_ROWS - 1, right: 0 },
      { top: 5, left: 0, bottom: 5, right: MAX_COLS - 1 },
      { top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 },
      { top: 15, left: 3, bottom: 16, right: 4 },
      { top: 100, left: 2, bottom: 5000, right: 9 },
    ];
    ranges.forEach((range, i) => index.add(range, i));
    // Compare against a plain scan at a spread of cells.
    for (const row of [0, 1, 5, 15, 16, 17, 100, 4999, 5000, 5001, MAX_ROWS - 1])
      for (const col of [0, 1, 2, 3, 4, 5, 9, 10, MAX_COLS - 1]) {
        const expected = ranges
          .map((r, i) =>
            row >= r.top && row <= r.bottom && col >= r.left && col <= r.right ? i : -1,
          )
          .filter((i) => i >= 0);
        expect(readersAt(index, row, col)).toEqual(expected);
      }
  });

  it('shares an entry between readers of one range and drops it with the last', () => {
    const index = new RangeIndex();
    const range = { top: 0, left: 0, bottom: 9, right: 0 };
    index.add(range, 1);
    index.add({ ...range }, 2);
    expect(index.size).toBe(1);
    expect(readersAt(index, 3, 0)).toEqual([1, 2]);
    index.remove(range, 1);
    expect(readersAt(index, 3, 0)).toEqual([2]);
    index.remove(range, 2);
    expect(index.size).toBe(0);
    expect(readersAt(index, 3, 0)).toEqual([]);
  });
});

describe('extractDeps', () => {
  const resolver = {
    sheetId: (name: string) => ({ SHEET1: 1, SHEET2: 2 })[name.toUpperCase()],
    sheetSpan: () => [1, 2],
    definedName: (name: string) => {
      const parsed = parseFormula(name === 'Rate' ? 'Sheet2!$B$1' : 'Rate*2');
      return parsed.ok ? parsed.ast : undefined;
    },
  };
  const deps = (formula: string) => {
    const parsed = parseFormula(formula);
    if (!parsed.ok) throw new Error(parsed.error.message);
    return extractDeps(parsed.ast, 1, resolver);
  };

  it('lists cells, ranges and names, following names', () => {
    const result = deps('A1+SUM(B1:B3)+Double+A1');
    expect(result.cells).toHaveLength(2);
    expect(result.ranges).toEqual([{ sheetId: 1, top: 0, left: 1, bottom: 2, right: 1 }]);
    expect(result.names).toEqual(['DOUBLE', 'RATE']);
    expect(result.volatile).toBe(false);
  });

  it('covers the box a range operator could give', () => {
    const { ranges } = deps('SUM(A1:INDEX(C:C,3))');
    expect(ranges).toContainEqual({ sheetId: 1, top: 0, left: 0, bottom: MAX_ROWS - 1, right: 2 });
  });

  it('notices volatile functions', () => {
    expect(deps('1+RAND()').volatile).toBe(true);
  });
});
