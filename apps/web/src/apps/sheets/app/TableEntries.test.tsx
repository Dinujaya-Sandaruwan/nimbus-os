import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { createTable, toggleTable } from '../features/tables';
import { commitEdit, startEdit } from '../shared/store/editing';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

/** Table1 over A1:B3 (Name, Score) in the grid. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const rows = [
    ['Name', 'Score'],
    ['Cleo', '7'],
    ['Abe', '9'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(id, row, col, text)));
  });
  createTable(store, { top: 0, left: 0, bottom: 2, right: 1 }, true);
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
    </SheetsContext.Provider>,
  );
  const type = (row: number, col: number, text: string) =>
    act(() => {
      store.getState().select({
        ranges: [{ top: row, left: col, bottom: row, right: col }],
        active: { row, col },
        activeRange: 0,
        anchor: { row, col },
      });
      startEdit(store, { text });
      commitEdit(store);
    });
  const table = () => activeSheetOf(store.getState()).tables?.[0];
  const value = (row: number, col: number) => store.getState().engine.getValue(id, row, col);
  return { store, type, table, value };
}

describe('Typing in and beside a table', () => {
  it('grows the table over a row typed under it, undoing the growth first', () => {
    const { store, type, table, value } = setup();
    type(3, 0, 'Bea');
    expect(table()?.range).toEqual({ top: 0, left: 0, bottom: 3, right: 1 });
    act(() => store.getState().undo());
    expect(table()?.range.bottom).toBe(2);
    expect(value(3, 0)).toBe('Bea');
  });

  it('takes in a column typed beside its header, named by what was typed', () => {
    const { type, table } = setup();
    type(0, 2, 'Bonus');
    expect(table()?.range.right).toBe(2);
    expect(table()?.columns.map((column) => column.name)).toEqual(['Name', 'Score', 'Bonus']);
  });

  it('fills an empty column with a formula typed in it, and new rows take it', () => {
    const { type, table, value } = setup();
    type(0, 2, 'Double');
    type(1, 2, '=B2*2');
    expect(value(2, 2)).toBe(18);
    expect(table()?.columns[2]?.formula).toBeDefined();
    type(3, 0, 'Bea');
    type(3, 1, '4');
    expect(value(3, 2)).toBe(8);
  });

  it("keeps what is typed in the total row as the column's total", () => {
    const { store, type, table } = setup();
    const made = table();
    if (!made) throw new Error('No table');
    act(() => void toggleTable(store, made, 'totalsRow', true));
    type(3, 0, 'Grand');
    expect(table()?.columns[0]?.totalsLabel).toBe('Grand');
    type(3, 1, '=SUBTOTAL(104,[Score])');
    expect(table()?.columns[1]?.totalsFunction).toBe('max');
  });

  it('turns a formula typed beside the data into a calculated column', () => {
    const { type, table, value } = setup();
    type(1, 2, '=B2+1');
    expect(table()?.range.right).toBe(2);
    expect(value(2, 2)).toBe(10);
  });
});
