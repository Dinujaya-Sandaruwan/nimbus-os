import { describe, expect, it } from 'vitest';

import { putCell } from '../../../shared/model/cells';
import { parseSqref } from '../../../shared/model/rangeList';
import { createSheet, type Sheet } from '../../../shared/model/sheet';

import { columnLabels, subtotalPlan, subtotalRows, type SubtotalOptions } from './subtotal';

const area = (sqref: string) => parseSqref(sqref)[0]!;

function list(): Sheet {
  const sheet = createSheet(1, 'S');
  putCell(sheet, 0, 0, { value: 'Region' });
  putCell(sheet, 0, 1, { value: 'Sales' });
  const rows: [string, number][] = [
    ['East', 1],
    ['east', 2],
    ['West', 3],
    ['West', 4],
    ['West', 5],
  ];
  rows.forEach(([region, sales], i) => {
    putCell(sheet, i + 1, 0, { value: region });
    putCell(sheet, i + 1, 1, { value: sales });
  });
  return sheet;
}

const options: SubtotalOptions = {
  groupBy: 0,
  fn: 'sum',
  columns: [1],
  summaryBelow: true,
  pageBreaks: false,
};

const landed = (plan: ReturnType<typeof subtotalPlan>) =>
  plan.inserts.map((insert, k) => [insert.before + k, insert.cells]);

describe('subtotalPlan', () => {
  it('adds a total after each run and a grand total, with Excel’s outline', () => {
    const plan = subtotalPlan(list(), area('A1:B6'), options);
    expect(landed(plan)).toEqual([
      [
        3,
        [
          { col: 0, value: 'East Total', bold: true },
          { col: 1, formula: 'SUBTOTAL(9,B2:B3)', bold: false },
        ],
      ],
      [
        7,
        [
          { col: 0, value: 'West Total', bold: true },
          { col: 1, formula: 'SUBTOTAL(9,B5:B7)', bold: false },
        ],
      ],
      [
        8,
        [
          { col: 0, value: 'Grand Total', bold: true },
          { col: 1, formula: 'SUBTOTAL(9,B2:B8)', bold: false },
        ],
      ],
    ]);
    expect([...plan.levels].sort((a, b) => a[0] - b[0])).toEqual([
      [1, 2],
      [2, 2],
      [3, 1],
      [4, 2],
      [5, 2],
      [6, 2],
      [7, 1],
    ]);
  });

  it('puts totals above the data, the grand total first', () => {
    const plan = subtotalPlan(list(), area('A1:B6'), {
      ...options,
      fn: 'count',
      summaryBelow: false,
      pageBreaks: true,
    });
    expect(
      landed(plan).map(([row, cells]) => [row, (cells as { value: string }[])[0]?.value]),
    ).toEqual([
      [1, 'Grand Count'],
      [2, 'East Count'],
      [5, 'West Count'],
    ]);
    expect(plan.inserts[2]?.cells[1]?.formula).toBe('SUBTOTAL(3,B7:B9)');
    expect(plan.inserts[0]?.cells[1]?.formula).toBe('SUBTOTAL(3,B3:B9)');
    expect([plan.levels.get(1), plan.levels.get(2), plan.levels.get(3)]).toEqual([undefined, 1, 2]);
    expect(plan.pageBreaks).toEqual([4]);
  });
});

describe('columnLabels and subtotalRows', () => {
  it('names columns by their header and finds SUBTOTAL rows bottom first', () => {
    const sheet = list();
    putCell(sheet, 3, 1, { formula: 'SUBTOTAL(9,B2:B3)', value: 3 });
    putCell(sheet, 6, 1, { formula: 'subtotal(9,B2:B6)', value: 15 });
    putCell(sheet, 5, 1, { formula: 'MYSUBTOTAL(1)', value: 0 });
    expect(columnLabels(sheet, area('A1:C7')).map((item) => item.label)).toEqual([
      'Region',
      'Sales',
      'Column C',
    ]);
    expect(subtotalRows(sheet, area('A1:B7'))).toEqual([6, 3]);
  });
});
