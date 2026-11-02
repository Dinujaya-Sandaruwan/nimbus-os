import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';

import { calculatedCells, planCalculatedColumn } from './calculated';
import { planAutoExpand } from './expand';
import { salesTable } from './testTable';

const ROWS = [
  ['Region', 'Amount', 'Tax'],
  ['North', 10, null],
  ['South', 20, null],
];

describe('planCalculatedColumn', () => {
  it('fills an empty column and keeps the formula for new rows', () => {
    const { sheet, table } = salesTable(ROWS);
    const edit = planCalculatedColumn(sheet, table, 2, 2, '=[@Amount]*B3');
    expect(edit?.table.columns[2]?.formula).toBe('[@Amount]*B2');
    expect(edit?.cells).toEqual([
      { row: 1, col: 2, input: { formula: '[@Amount]*B2' } },
      { row: 2, col: 2, input: { formula: '[@Amount]*B3' } },
    ]);
  });

  it('leaves a column with other values to the typed cell', () => {
    const { sheet, table } = salesTable(ROWS);
    putCell(sheet, 1, 2, { value: 5 });
    const edit = planCalculatedColumn(sheet, table, 2, 2, '=[@Amount]*2');
    expect(edit?.table).toBe(table);
    expect(edit?.cells).toEqual([{ row: 2, col: 2, input: { formula: '[@Amount]*2' } }]);
    expect(planCalculatedColumn(sheet, table, 0, 2, '=1')).toBeUndefined();
  });

  it('replaces a calculated formula across the column', () => {
    const { sheet, table } = salesTable(ROWS);
    table.columns[2]!.formula = '[@Amount]*2';
    putCell(sheet, 1, 2, { formula: '[@Amount]*2', value: 20 });
    putCell(sheet, 2, 2, { formula: '[@Amount]*2', value: 40 });
    const edit = planCalculatedColumn(sheet, table, 1, 2, '[@Amount]*3');
    expect(edit?.cells).toHaveLength(2);
    expect(edit?.table.columns[2]?.formula).toBe('[@Amount]*3');
  });
});

describe('planAutoExpand', () => {
  it('takes a row typed below, filling calculated columns', () => {
    const { sheet, table } = salesTable(ROWS);
    table.columns[2]!.formula = 'B2*2';
    const edit = planAutoExpand(sheet, 3, 0, 'East');
    expect(edit?.table.range).toEqual({ top: 0, left: 0, bottom: 3, right: 2 });
    expect(edit?.table.autoFilter?.range.bottom).toBe(3);
    expect(edit?.cells).toEqual([{ row: 3, col: 2, input: { formula: 'B4*2' } }]);
    expect(calculatedCells(table, 1, 1)).toEqual([{ row: 1, col: 2, input: { formula: 'B2*2' } }]);
  });

  it('takes a column typed to the right, named by its header or ColumnN', () => {
    const { sheet } = salesTable(ROWS);
    const header = planAutoExpand(sheet, 0, 3, 'region');
    expect(header?.table.columns[3]).toEqual({ id: 4, name: 'region2' });
    expect(header?.cells).toEqual([{ row: 0, col: 3, input: 'region2' }]);
    const data = planAutoExpand(sheet, 2, 3, 7);
    expect(data?.table.columns[3]?.name).toBe('Column1');
    expect(data?.cells).toEqual([{ row: 0, col: 3, input: 'Column1' }]);
    expect(planAutoExpand(sheet, 3, 3, 1)).toBeUndefined();
  });

  it("doesn't grow past a total row or into another table", () => {
    const { sheet, table } = salesTable(ROWS);
    table.totalsRow = true;
    expect(planAutoExpand(sheet, 3, 0, 'East')).toBeUndefined();
    table.totalsRow = false;
    sheet.tables = [
      table,
      { ...table, id: 2, name: 'Other', range: { top: 3, left: 0, bottom: 5, right: 2 } },
    ];
    expect(planAutoExpand(sheet, 3, 0, 'East')).toBeUndefined();
  });
});
