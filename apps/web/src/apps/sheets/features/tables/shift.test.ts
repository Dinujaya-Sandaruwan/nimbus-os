import { describe, expect, it } from 'vitest';

import type { Table } from '../../shared/model/table';

import { PARTIAL_SHIFT_ERROR, shiftTables, type SheetShift, type TablesShift } from './shift';
import { salesTable } from './testTable';

/** Sales on B2:C5: header, three data rows; Region and Amount. */
function setup(): Table {
  const { table } = salesTable([
    ['Region', 'Amount'],
    ['North', 10],
    ['South', 20],
    ['East', 30],
  ]);
  const moved = { ...table, range: { top: 1, left: 1, bottom: 4, right: 2 } };
  moved.autoFilter = {
    range: { top: 1, left: 1, bottom: 4, right: 2 },
    columns: [{ col: 1, criteria: { kind: 'values', values: ['10'], blank: false, dates: [] } }],
  };
  return moved;
}

function run(table: Table, shift: SheetShift): TablesShift {
  const out = shiftTables([table], shift);
  if ('error' in out) throw new Error(out.error);
  return out;
}

describe('shiftTables: rows', () => {
  it('moves a table below inserted rows and grows one with rows inserted inside', () => {
    const table = setup();
    expect(run(table, { type: 'insert', axis: 'rows', at: 0, count: 2 }).tables[0]).toMatchObject({
      range: { top: 3, bottom: 6 },
      autoFilter: { range: { top: 3, bottom: 6 } },
    });
    table.columns[1]!.formula = 'B3*2';
    const grown = run(table, { type: 'insert', axis: 'rows', at: 3, count: 1 });
    expect(grown.tables[0]?.range).toEqual({ top: 1, left: 1, bottom: 5, right: 2 });
    expect(grown.tables[0]?.autoFilter?.columns[0]?.col).toBe(1);
    expect(grown.cells).toEqual([{ row: 3, col: 2, input: { formula: 'B4*2' } }]);
    expect(run(table, { type: 'insert', axis: 'rows', at: 5, count: 1 }).tables[0]).toBe(table);
  });

  it('shrinks with deleted rows and goes when all of it is deleted', () => {
    const table = setup();
    expect(run(table, { type: 'delete', axis: 'rows', at: 2, count: 2 }).tables[0]?.range).toEqual({
      top: 1,
      left: 1,
      bottom: 2,
      right: 2,
    });
    expect(run(table, { type: 'delete', axis: 'rows', at: 0, count: 2 }).tables[0]).toMatchObject({
      range: { top: 0, bottom: 2 },
      headerRow: false,
    });
    expect(run(table, { type: 'delete', axis: 'rows', at: 0, count: 6 }).tables).toEqual([]);
  });

  it('refuses to shift some of a table’s cells and not the rest', () => {
    const table = setup();
    const partial = {
      type: 'insert',
      axis: 'rows',
      at: 2,
      count: 1,
      span: { start: 2, end: 5 },
    } as const;
    expect(shiftTables([table], partial)).toEqual({ error: PARTIAL_SHIFT_ERROR });
    const whole = run(table, { ...partial, span: { start: 0, end: 5 } });
    expect(whole.tables[0]?.range.bottom).toBe(5);
    const beside = run(table, { ...partial, span: { start: 4, end: 5 } });
    expect(beside.tables[0]).toBe(table);
  });
});

describe('shiftTables: columns', () => {
  it('adds ColumnN columns inserted inside, moving filter criteria along', () => {
    const table = setup();
    const out = run(table, { type: 'insert', axis: 'cols', at: 2, count: 1 });
    expect(out.tables[0]?.columns.map((column) => column.name)).toEqual([
      'Region',
      'Column1',
      'Amount',
    ]);
    expect(out.tables[0]?.columns[1]?.id).toBe(3);
    expect(out.tables[0]?.autoFilter?.columns[0]?.col).toBe(2);
    expect(out.cells).toEqual([{ row: 1, col: 2, input: 'Column1' }]);
  });

  it('drops deleted columns and the table with its last one', () => {
    const table = setup();
    const out = run(table, { type: 'delete', axis: 'cols', at: 0, count: 2 });
    expect(out.tables[0]).toMatchObject({
      range: { left: 0, right: 0 },
      columns: [{ name: 'Amount' }],
    });
    expect(out.tables[0]?.autoFilter?.columns).toEqual([
      expect.objectContaining({ col: 0 }) as unknown,
    ]);
    expect(run(table, { type: 'delete', axis: 'cols', at: 1, count: 2 }).tables).toEqual([]);
  });
});
