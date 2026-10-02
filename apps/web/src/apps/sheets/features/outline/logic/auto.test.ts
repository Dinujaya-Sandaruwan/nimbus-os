import { describe, expect, it } from 'vitest';

import { putCell } from '../../../shared/model/cells';
import { parseSqref } from '../../../shared/model/rangeList';
import { createSheet } from '../../../shared/model/sheet';

import { autoOutline, formulaRanges, NO_OUTLINE } from './auto';

const area = (sqref: string) => parseSqref(sqref)[0]!;

describe('formulaRanges', () => {
  it('finds same-sheet references, skipping text, functions and other sheets', () => {
    expect(formulaRanges('SUM(B2:B4)+"A1"+Other!C3+LOG10(2)+$D$5')).toEqual([
      expect.objectContaining(area('B2:B4')),
      expect.objectContaining(area('D5')),
    ]);
  });
});

describe('autoOutline', () => {
  it('groups the rows and columns summary formulas add up, nesting totals of totals', () => {
    const sheet = createSheet(1, 'S');
    for (const row of [1, 2, 4, 5]) putCell(sheet, row, 1, { value: row });
    putCell(sheet, 3, 1, { formula: 'SUM(B2:B3)', value: 3 });
    putCell(sheet, 6, 1, { formula: 'SUM(B5:B6)', value: 9 });
    putCell(sheet, 7, 1, { formula: 'SUBTOTAL(9,B2:B7)', value: 12 });
    putCell(sheet, 1, 4, { formula: 'SUM(B2:D2)', value: 1 });
    const result = autoOutline(sheet, area('A1:E8'));
    if ('problem' in result) throw new Error(result.problem);
    expect([...result.rows].sort((a, b) => a[0] - b[0])).toEqual([
      [1, 2],
      [2, 2],
      [3, 1],
      [4, 2],
      [5, 2],
      [6, 1],
    ]);
    expect([...result.cols]).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
  });

  it('complains when nothing is summed', () => {
    const sheet = createSheet(1, 'S');
    putCell(sheet, 0, 0, { value: 1 });
    expect(autoOutline(sheet, area('A1:C3'))).toEqual({ problem: NO_OUTLINE });
  });
});
