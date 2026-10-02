import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import type { CellValue } from '../../shared/model/values';
import { createWorkbook } from '../../shared/model/workbook';

import { currentRegion, guessHeaders, planCreateTable } from './create';

/** A workbook whose first sheet holds `rows` from A1. */
function setup(rows: CellValue[][]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0]!;
  rows.forEach((values, row) =>
    values.forEach((value, col) => {
      if (value !== null) putCell(sheet, row, col, { value });
    }),
  );
  return { workbook, sheet };
}

describe('currentRegion', () => {
  it('grows to the block bounded by blank rows and columns', () => {
    const { sheet } = setup([
      ['Region', 'Amount', null, 'x'],
      ['North', 10],
      ['South', null],
      [null, null, 5],
      [],
      ['Far'],
    ]);
    expect(currentRegion(sheet, 1, 0)).toEqual({ top: 0, left: 0, bottom: 3, right: 3 });
    expect(currentRegion(sheet, 5, 0)).toEqual({ top: 5, left: 0, bottom: 5, right: 0 });
    expect(currentRegion(sheet, 8, 8)).toEqual({ top: 8, left: 8, bottom: 8, right: 8 });
  });
});

describe('guessHeaders', () => {
  it('sees text over data as headers', () => {
    const { sheet } = setup([
      ['Region', 'Amount'],
      ['North', 10],
    ]);
    expect(guessHeaders(sheet, { top: 0, left: 0, bottom: 1, right: 1 })).toBe(true);
    expect(guessHeaders(sheet, { top: 1, left: 0, bottom: 1, right: 1 })).toBe(false);
  });
});

describe('planCreateTable', () => {
  it('names columns from the header row, making them text and unique', () => {
    const { workbook, sheet } = setup([
      ['Region', 2024, null, 'region'],
      ['North', 1, 2, 3],
    ]);
    const plan = planCreateTable(workbook, sheet, { top: 0, left: 0, bottom: 1, right: 3 }, true);
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.table.name).toBe('Table1');
    expect(plan.table.columns.map((column) => column.name)).toEqual([
      'Region',
      '2024',
      'Column3',
      'region2',
    ]);
    expect(plan.cells).toEqual([
      { row: 0, col: 1, input: '2024' },
      { row: 0, col: 2, input: 'Column3' },
      { row: 0, col: 3, input: 'region2' },
    ]);
    expect(plan.shift).toBeUndefined();
    expect(plan.table.autoFilter?.range).toEqual({ top: 0, left: 0, bottom: 1, right: 3 });
    expect(plan.table.style.name).toBe('TableStyleMedium2');
  });

  it('inserts a header row of Column1… above data without headers', () => {
    const { workbook, sheet } = setup([
      [1, 2],
      [3, 4],
    ]);
    workbook.names = [{ name: 'Table1', formula: '1' }];
    const plan = planCreateTable(workbook, sheet, { top: 0, left: 0, bottom: 1, right: 1 }, false);
    if ('error' in plan) throw new Error(plan.error);
    expect(plan.table.name).toBe('Table2');
    expect(plan.shift).toEqual({ row: 0, left: 0, right: 1, count: 1 });
    expect(plan.table.range).toEqual({ top: 0, left: 0, bottom: 2, right: 1 });
    expect(plan.cells).toEqual([
      { row: 0, col: 0, input: 'Column1' },
      { row: 0, col: 1, input: 'Column2' },
    ]);
  });

  it('refuses to overlap another table or a spill', () => {
    const { workbook, sheet } = setup([
      ['a', 'b'],
      [1, 2],
    ]);
    const first = planCreateTable(workbook, sheet, { top: 0, left: 0, bottom: 1, right: 1 }, true);
    if ('error' in first) throw new Error(first.error);
    sheet.tables = [first.table];
    expect(
      planCreateTable(workbook, sheet, { top: 1, left: 1, bottom: 3, right: 2 }, true),
    ).toEqual({ error: "A table can't overlap another table." });
    putCell(sheet, 5, 0, { formula: 'SEQUENCE(2)', value: 1, spill: { rows: 2, cols: 1 } });
    expect(
      planCreateTable(workbook, sheet, { top: 4, left: 0, bottom: 6, right: 0 }, true),
    ).toEqual({ error: "Spill ranges aren't supported in tables." });
    const next = planCreateTable(workbook, sheet, { top: 0, left: 4, bottom: 1, right: 4 }, true);
    expect('error' in next ? next.error : next.table).toMatchObject({ id: 2, name: 'Table2' });
  });
});
