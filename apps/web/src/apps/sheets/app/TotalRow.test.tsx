import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createTable, toggleTable } from '../features/tables';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

beforeAll(() => {
  // The menu drops down in a Popover, which jsdom has no ResizeObserver for.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(cleanup);

/** Table1 over A1:B4 (Name, Score) with a total row in A5:B5, in the grid. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const rows = [
    ['Name', 'Score'],
    ['Cleo', '7'],
    ['Abe', '9'],
    ['Bea', '2'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(id, row, col, text)));
  });
  createTable(store, { top: 0, left: 0, bottom: 3, right: 1 }, true);
  const table = () => activeSheetOf(store.getState()).tables?.[0];
  const made = table();
  if (!made) throw new Error('No table');
  toggleTable(store, made, 'totalsRow', true);
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const select = (row: number, col: number) =>
    act(() =>
      store.getState().select({
        ranges: [{ top: row, left: col, bottom: row, right: col }],
        active: { row, col },
        activeRange: 0,
        anchor: { row, col },
      }),
    );
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const total = () => store.getState().engine.getValue(id, 4, 1);
  return { store, table, select, total };
}

const arrow = () => screen.queryByRole('button', { name: 'Total Row' });

describe("A table's total row", () => {
  it('has an arrow only on the active cell of the total row', () => {
    const { select } = setup();
    select(2, 1);
    expect(arrow()).toBeNull();
    select(4, 1);
    expect(arrow()).toBeTruthy();
  });

  it("sets the column's function from the arrow's menu, and undoes", async () => {
    const { store, table, select, total } = setup();
    select(4, 1);
    expect(total()).toBe(18);
    act(() => {
      fireEvent.click(arrow()!);
    });
    expect(screen.getByRole('menuitemradio', { name: 'Sum' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitemradio', { name: 'Max' }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(table()?.columns[1]?.totalsFunction).toBe('max');
    expect(total()).toBe(9);
    act(() => store.getState().undo());
    expect(table()?.columns[1]?.totalsFunction).toBe('sum');
    expect(total()).toBe(18);
  });
});
