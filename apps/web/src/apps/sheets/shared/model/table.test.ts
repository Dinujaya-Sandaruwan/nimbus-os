import { describe, expect, it } from 'vitest';

import { createSheet } from './sheet';
import {
  DEFAULT_TABLE_STYLE,
  findTable,
  tableAt,
  tableColumnIndex,
  tableDataRange,
  type Table,
} from './table';

function table(overrides: Partial<Table> = {}): Table {
  return {
    id: 1,
    name: 'Table1',
    range: { top: 0, left: 0, bottom: 4, right: 1 },
    headerRow: true,
    totalsRow: false,
    columns: [
      { id: 1, name: 'Region' },
      { id: 2, name: 'Sales' },
    ],
    style: { ...DEFAULT_TABLE_STYLE },
    ...overrides,
  };
}

describe('tables', () => {
  it('finds the data rows between the header and total rows', () => {
    expect(tableDataRange(table())).toEqual({ top: 1, left: 0, bottom: 4, right: 1 });
    expect(tableDataRange(table({ totalsRow: true, headerRow: false }))).toEqual({
      top: 0,
      left: 0,
      bottom: 3,
      right: 1,
    });
    const empty = table({ range: { top: 0, left: 0, bottom: 1, right: 1 }, totalsRow: true });
    expect(tableDataRange(empty)).toBeUndefined();
  });

  it('finds the table covering a cell and a column by name, ignoring case', () => {
    const first = table();
    expect(tableAt([first], 4, 1)).toBe(first);
    expect(tableAt([first], 5, 1)).toBeUndefined();
    expect(tableAt(undefined, 0, 0)).toBeUndefined();
    expect(tableColumnIndex(first, 'SALES')).toBe(1);
    expect(tableColumnIndex(first, 'Cost')).toBe(-1);
  });

  it('finds a table by name on any sheet', () => {
    const one = createSheet(1, 'Sheet1');
    const two = createSheet(2, 'Sheet2');
    const sales = table({ name: 'Sales' });
    two.tables = [sales];
    expect(findTable([one, two], 'sales')).toEqual({ sheet: two, table: sales });
    expect(findTable([one, two], 'Table1')).toBeUndefined();
  });
});
