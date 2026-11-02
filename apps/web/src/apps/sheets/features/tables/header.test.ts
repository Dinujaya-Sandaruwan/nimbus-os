import { describe, expect, it } from 'vitest';

import { setHeaderRow } from './header';
import { salesTable } from './testTable';

const rows = () =>
  salesTable([
    ['Name', 'Sales'],
    ['Ann', 10],
    ['Bo', 20],
  ]);

describe('setHeaderRow', () => {
  it('clears the header cells and starts the table at its data when turned off', () => {
    const { sheet, table } = rows();
    const edit = setHeaderRow(sheet, table, false);
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.table).toMatchObject({ headerRow: false, range: { top: 1, bottom: 2 } });
    expect(edit.table.autoFilter).toBeUndefined();
    expect(edit.cells).toEqual([
      { row: 0, col: 0, input: null },
      { row: 0, col: 1, input: null },
    ]);
    expect(edit.shift).toBeUndefined();
  });

  it('puts the names back in an empty row above when turned on', () => {
    const { sheet, table } = rows();
    const off = setHeaderRow(sheet, table, false);
    if ('error' in off) throw new Error(off.error);
    sheet.cells.delete(0);
    const edit = setHeaderRow(sheet, off.table, true);
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.table).toMatchObject({ headerRow: true, range: { top: 0, bottom: 2 } });
    expect(edit.table.autoFilter?.range).toEqual({ top: 0, left: 0, bottom: 2, right: 1 });
    expect(edit.cells.map((cell) => cell.input)).toEqual(['Name', 'Sales']);
    expect(edit.shift).toBeUndefined();
  });

  it('shifts the table down for its header when the row above is taken or missing', () => {
    const { sheet, table } = rows();
    const headless = { ...table, headerRow: false };
    const edit = setHeaderRow(sheet, headless, true);
    if ('error' in edit) throw new Error(edit.error);
    expect(edit.shift).toEqual({ row: 0, left: 0, right: 1, count: 1 });
    expect(edit.table.range).toEqual({ top: 0, left: 0, bottom: 3, right: 1 });
    expect(edit.cells[0]).toEqual({ row: 0, col: 0, input: 'Name' });
  });
});
