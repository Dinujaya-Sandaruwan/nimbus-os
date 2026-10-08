import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { TOP10_FILTER } from '../features/filter';
import { createTable, toggleTable } from '../features/tables';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

/** Table1 over A1:B4 (Name, Score) in the grid, with a SUBTOTAL under it. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const rows = [
    ['Name', 'Score'],
    ['Cleo', '7'],
    ['Abe', '9'],
    ['Bea', '3'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(id, row, col, text)));
    tx.enter(id, 6, 1, '=SUBTOTAL(109,B2:B4)');
  });
  createTable(store, { top: 0, left: 0, bottom: 3, right: 1 }, true);
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const table = () => sheet().tables?.[0];
  const owned = () => {
    const found = table();
    if (!found) throw new Error('No table');
    return found;
  };
  const names = () => [1, 2, 3].map((row) => store.getState().engine.getValue(id, row, 0));
  const total = () => store.getState().engine.getValue(id, 6, 1);
  return { store, sheet, table, owned, names, total };
}

const button = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}:`) });

describe("A table's filter buttons", () => {
  it('show on its header row, and go with the header row or Filter Button', () => {
    const { store, sheet, owned } = setup();
    expect(sheet().autoFilter).toBeUndefined();
    expect(button('Name').title).toBe('Name: (Showing All)');
    expect(button('Score')).toBeTruthy();
    act(() => void toggleTable(store, owned(), 'filterButton', false));
    expect(screen.queryByRole('button', { name: /^Name:/ })).toBeNull();
    act(() => store.getState().undo());
    expect(button('Name')).toBeTruthy();
    act(() => void toggleTable(store, owned(), 'headerRow', false));
    expect(screen.queryByRole('button', { name: /^Name:/ })).toBeNull();
  });

  it("filter the table's rows, keeping the criteria on the table, and undo", async () => {
    const { store, sheet, table, total } = setup();
    act(() => {
      fireEvent.click(button('Name'));
    });
    const menu = screen.getByRole('menu', { name: 'Filter Name' });
    fireEvent.click(within(menu).getByLabelText('Abe'));
    await act(async () => {
      fireEvent.click(within(menu).getByRole('button', { name: 'OK' }));
      await Promise.resolve();
    });
    expect([...sheet().hiddenRows]).toEqual([2]);
    expect(total()).toBe(10);
    expect(sheet().autoFilter).toBeUndefined();
    expect(table()?.autoFilter?.columns[0]?.criteria).toBeDefined();
    expect(button('Name').title).not.toBe('Name: (Showing All)');
    act(() => store.getState().undo());
    expect(sheet().hiddenRows.size).toBe(0);
    expect(table()?.autoFilter?.columns).toEqual([]);
  });

  it("sort the table's data, marking the button from the table's sort", async () => {
    const { table, names } = setup();
    act(() => {
      fireEvent.click(button('Score'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Sort Largest to Smallest' }));
      await Promise.resolve();
    });
    expect(names()).toEqual(['Abe', 'Cleo', 'Bea']);
    expect(table()?.sort).toBeDefined();
    expect(button('Score').title).toContain('Sorted Descending');
  });

  it('show the rows they hid when Filter Button goes off, and hide them again on undo', async () => {
    const { store, sheet, owned } = setup();
    act(() => {
      fireEvent.click(button('Name'));
    });
    const menu = screen.getByRole('menu', { name: 'Filter Name' });
    fireEvent.click(within(menu).getByLabelText('Abe'));
    await act(async () => {
      fireEvent.click(within(menu).getByRole('button', { name: 'OK' }));
      await Promise.resolve();
    });
    expect([...sheet().hiddenRows]).toEqual([2]);
    act(() => void toggleTable(store, owned(), 'filterButton', false));
    expect(sheet().hiddenRows.size).toBe(0);
    expect(sheet().filteredRows).toBeUndefined();
    act(() => store.getState().undo());
    expect([...sheet().hiddenRows]).toEqual([2]);
  });

  it("open the column's dialogs for the table", () => {
    const { store, table } = setup();
    act(() =>
      store.getState().openDialog(TOP10_FILTER, JSON.stringify({ col: 1, table: table()?.id })),
    );
    expect(screen.getByRole('dialog', { name: 'Top 10 AutoFilter' })).toBeTruthy();
  });
});
