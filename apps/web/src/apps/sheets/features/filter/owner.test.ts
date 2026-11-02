import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import type { AutoFilter } from '../../shared/model/filter';
import { createSheet } from '../../shared/model/sheet';
import { createSortState, valueCondition } from '../../shared/model/sort';
import { DEFAULT_TABLE_STYLE, type Table } from '../../shared/model/table';

import { filterPatch, ownedFilter, ownedRange, tableOf } from './owner';

const range = { top: 0, left: 0, bottom: 3, right: 1 };
const sort = createSortState({ ...range, top: 1 }, [
  valueCondition({ ...range, top: 1, right: 0 }),
]);

function sheetWithTable() {
  const sheet = createSheet(1, 'Sheet1');
  const table: Table = {
    id: 7,
    name: 'Table1',
    range,
    headerRow: true,
    totalsRow: false,
    columns: [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
    ],
    style: { ...DEFAULT_TABLE_STYLE },
    autoFilter: { range, columns: [] },
    sort,
  };
  sheet.tables = [table];
  sheet.autoFilter = { range: { top: 10, left: 0, bottom: 12, right: 0 }, columns: [] };
  return sheet;
}

describe('filter owners', () => {
  it("reads the sheet's AutoFilter, or a table's with the table's sort", () => {
    const sheet = sheetWithTable();
    expect(ownedFilter(sheet)).toBe(sheet.autoFilter);
    expect(ownedFilter(sheet, 7)).toEqual({ range, columns: [], sort });
    expect(ownedFilter(sheet, 8)).toBeUndefined();
  });

  it("grows only the sheet's range over rows typed under it", () => {
    const sheet = sheetWithTable();
    putCell(sheet, 4, 0, { value: 'more' });
    const filter = ownedFilter(sheet, 7)!;
    expect(ownedRange(sheet, filter, 7).range).toEqual(range);
    expect(ownedRange(sheet, { range, columns: [] }).range.bottom).toBe(4);
  });

  it("writes a table's filter without the sort, or takes it away", () => {
    const sheet = sheetWithTable();
    const filter: AutoFilter = { range, columns: [{ col: 1 }], sort };
    expect(filterPatch(sheet, filter)).toEqual({ autoFilter: filter });
    const [table] = filterPatch(sheet, filter, 7).tables ?? [];
    expect(table?.autoFilter).toEqual({ range, columns: [{ col: 1 }] });
    expect(table?.sort).toBe(sort);
    expect(filterPatch(sheet, undefined, 7).tables?.[0]?.autoFilter).toBeUndefined();
  });

  it("reads the table a dialog's target names", () => {
    expect(tableOf(JSON.stringify({ col: 0, table: 7 }))).toBe(7);
    expect(tableOf(JSON.stringify({ col: 0 }))).toBeUndefined();
    expect(tableOf('nonsense')).toBeUndefined();
    expect(tableOf(null)).toBeUndefined();
  });
});
