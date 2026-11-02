import { describe, expect, it } from 'vitest';

import { deleteCells, insertCells } from '../features/cells/cells';
import { createTable, PARTIAL_SHIFT_ERROR, tableShifter } from '../features/tables';
import { MAX_COLS, MAX_ROWS, type RangeRef } from '../shared/model/address';
import { getValue } from '../shared/model/cells';
import { activeSheetOf, createSheetsStore } from '../shared/store/store';

/** A sheet with Table1 over B2:C4 (Name, Sales) and a total of its sales in E2. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    [
      ['Name', 'Sales'],
      ['Ann', 10],
      ['Bo', 20],
    ].forEach((values, row) =>
      values.forEach((value, col) => tx.setCell(id, row + 1, col + 1, value)),
    );
  });
  expect(createTable(store, { top: 1, left: 1, bottom: 3, right: 2 }, true)).toBeUndefined();
  store.getState().transact('Typing', (tx) => tx.enter(id, 1, 4, '=SUM(Table1[Sales])'));
  store.getState().set({ shifters: [tableShifter] });
  const select = (range: RangeRef) =>
    store.getState().select({
      ranges: [range],
      active: { row: range.top, col: range.left },
      activeRange: 0,
      anchor: { row: range.top, col: range.left },
    });
  const sheet = () => activeSheetOf(store.getState());
  const table = () => sheet().tables?.[0];
  const value = (row: number, col: number) => getValue(sheet(), row, col);
  return { store, select, table, value };
}

const rows = (top: number, bottom = top) => ({ top, left: 0, bottom, right: MAX_COLS - 1 });
const cols = (left: number, right = left) => ({ top: 0, left, bottom: MAX_ROWS - 1, right });

describe('tables as cells are inserted and deleted', () => {
  it('move down with rows inserted above, and back on undo', () => {
    const { store, select, table } = setup();
    select(rows(0));
    expect(insertCells(store, 'rows')).toBe(true);
    expect(table()?.range).toEqual({ top: 2, left: 1, bottom: 4, right: 2 });
    store.getState().undo();
    expect(table()?.range).toEqual({ top: 1, left: 1, bottom: 3, right: 2 });
  });

  it('grow with rows inserted inside, their formulas still counting the whole table', () => {
    const { store, select, table, value } = setup();
    select(rows(3));
    insertCells(store, 'rows');
    expect(table()?.range).toEqual({ top: 1, left: 1, bottom: 4, right: 2 });
    store.getState().transact('Typing', (tx) => tx.setCell(store.getState().activeSheet, 3, 2, 5));
    expect(value(1, 4)).toBe(35);
  });

  it('take a new column with a header when columns are inserted inside', () => {
    const { store, select, table, value } = setup();
    select(cols(2));
    insertCells(store, 'cols');
    expect(table()?.columns.map((column) => column.name)).toEqual(['Name', 'Column1', 'Sales']);
    expect(value(1, 2)).toBe('Column1');
  });

  it('go when all their columns are deleted', () => {
    const { store, select, table } = setup();
    select(cols(1, 2));
    deleteCells(store, 'cols');
    expect(table()).toBeUndefined();
  });

  it('refuse to shift some of a table’s cells and not the rest', () => {
    const { store, select, table } = setup();
    select({ top: 2, left: 2, bottom: 2, right: 2 });
    expect(insertCells(store, 'down')).toBe(false);
    expect(store.getState().dialogTarget).toContain(PARTIAL_SHIFT_ERROR);
    expect(table()?.range).toEqual({ top: 1, left: 1, bottom: 3, right: 2 });
  });
});
