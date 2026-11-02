import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';

import { salesTable } from './testTable';
import { setTotalsFunction, setTotalsRow, totalsFormula, typedTotals } from './totals';

const ROWS = [
  ['Region', 'Amount'],
  ['North', 10],
  ['South', 20],
];

describe('totalsFormula', () => {
  it('spells SUBTOTAL with the 10x codes over the column', () => {
    expect(totalsFormula('sum', 'Sales')).toBe('SUBTOTAL(109,[Sales])');
    expect(totalsFormula('average', 'Unit Price')).toBe('SUBTOTAL(101,[Unit Price])');
    expect(totalsFormula('countNums', 'Qty #')).toBe("SUBTOTAL(102,[Qty '#])");
  });
});

describe('setTotalsRow', () => {
  it('labels the first column Total and sums the last', () => {
    const { sheet, table } = salesTable(ROWS);
    const edit = setTotalsRow(sheet, table, true);
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.table.range.bottom).toBe(3);
    expect(edit.table.totalsRow).toBe(true);
    expect(edit.table.autoFilter?.range.bottom).toBe(2);
    expect(edit.cells).toEqual([
      { row: 3, col: 0, input: 'Total' },
      { row: 3, col: 1, input: { formula: 'SUBTOTAL(109,[Amount])' } },
    ]);
    expect(edit.shift).toBeUndefined();
  });

  it('counts a last column without numbers and shifts cells below down', () => {
    const { sheet, table } = salesTable([
      ['Amount', 'Region'],
      [1, 'North'],
    ]);
    putCell(sheet, 2, 1, { value: 'below' });
    const edit = setTotalsRow(sheet, table, true);
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.cells[1]).toEqual({ row: 2, col: 1, input: { formula: 'SUBTOTAL(103,[Region])' } });
    expect(edit.shift).toEqual({ row: 2, left: 0, right: 1, count: 1 });
  });

  it('clears the row when turned off and remembers its functions', () => {
    const { sheet, table } = salesTable(ROWS);
    const on = setTotalsRow(sheet, table, true);
    if ('error' in on) throw new Error(on.error);
    const average = setTotalsFunction(on.table, 1, 'average');
    expect(average.cells).toEqual([
      { row: 3, col: 1, input: { formula: 'SUBTOTAL(101,[Amount])' } },
    ]);
    const off = setTotalsRow(sheet, average.table, false);
    if ('error' in off) throw new Error(off.error);
    expect(off.table.range.bottom).toBe(2);
    expect(off.cells.map((cell) => cell.input)).toEqual([null, null]);
    const again = setTotalsRow(sheet, off.table, true);
    if ('error' in again) throw new Error(again.error);
    expect(again.cells[1]?.input).toEqual({ formula: 'SUBTOTAL(101,[Amount])' });
  });

  it('chooses None, and reads typed totals back as functions, formulas or labels', () => {
    const { sheet, table } = salesTable(ROWS);
    const on = setTotalsRow(sheet, table, true);
    if ('error' in on) throw new Error(on.error);
    expect(setTotalsFunction(on.table, 1, null).cells[0]?.input).toBeNull();
    const typed = typedTotals(on.table, 1, { formula: '=subtotal(104,[Amount])' });
    expect(typed.columns[1]).toEqual({ id: 2, name: 'Amount', totalsFunction: 'max' });
    expect(typedTotals(on.table, 1, { formula: 'SUM([Amount])' }).columns[1]).toMatchObject({
      totalsFunction: 'custom',
      totalsFormula: 'SUM([Amount])',
    });
    expect(typedTotals(on.table, 0, 'All').columns[0]).toEqual({
      id: 1,
      name: 'Region',
      totalsLabel: 'All',
    });
  });
});
