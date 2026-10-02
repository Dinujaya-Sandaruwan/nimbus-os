import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';

import { planResize, RESIZE_ERROR } from './resize';
import { salesTable } from './testTable';

const ROWS = [
  ['Region', 'Amount'],
  ['North', 10],
  ['South', 20],
];

describe('planResize', () => {
  it('takes new columns from their header cells and keeps the old by place', () => {
    const { sheet, table } = salesTable(ROWS);
    putCell(sheet, 0, 2, { value: 'region' });
    const edit = planResize(sheet, table, { top: 0, left: 1, bottom: 4, right: 3 });
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.table.columns).toEqual([
      { id: 2, name: 'Amount' },
      { id: 3, name: 'region' },
      { id: 4, name: 'Column2' },
    ]);
    expect(edit.cells).toEqual([{ row: 0, col: 3, input: 'Column2' }]);
    expect(edit.table.autoFilter?.range).toEqual({ top: 0, left: 1, bottom: 4, right: 3 });
  });

  it('moves the total row to the new last row', () => {
    const { sheet, table } = salesTable([...ROWS, ['Total', null]]);
    table.totalsRow = true;
    table.columns[0]!.totalsLabel = 'Total';
    table.columns[1]!.totalsFunction = 'sum';
    const edit = planResize(sheet, table, { top: 0, left: 0, bottom: 5, right: 1 });
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.cells).toEqual([
      { row: 3, col: 0, input: null },
      { row: 3, col: 1, input: null },
      { row: 5, col: 0, input: 'Total' },
      { row: 5, col: 1, input: { formula: 'SUBTOTAL(109,[Amount])' } },
    ]);
  });

  it('refuses to move the header row, miss the table or overlap another', () => {
    const { sheet, table } = salesTable(ROWS);
    expect(planResize(sheet, table, { top: 1, left: 0, bottom: 3, right: 1 })).toEqual({
      error: RESIZE_ERROR,
    });
    expect(planResize(sheet, table, { top: 0, left: 5, bottom: 3, right: 6 })).toEqual({
      error: RESIZE_ERROR,
    });
    sheet.tables = [table, { ...table, id: 2, range: { top: 0, left: 3, bottom: 2, right: 3 } }];
    expect(planResize(sheet, table, { top: 0, left: 0, bottom: 2, right: 3 })).toEqual({
      error: "A table can't overlap another table.",
    });
  });
});
