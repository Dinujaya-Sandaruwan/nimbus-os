import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { CUSTOM_FILTER, TOP10_FILTER, clearAutoFilter, toggleAutoFilter } from '../features/filter';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

/** Names and scores under a header, with a SUBTOTAL under them, in the grid. */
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
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const total = () => store.getState().engine.getValue(id, 6, 1);
  return { store, sheet, total };
}

const button = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}:`) });

describe('Data > Filter', () => {
  it('puts buttons on the current region’s header and takes them off again', () => {
    const { store, sheet } = setup();
    act(() => toggleAutoFilter(store));
    expect(sheet().autoFilter?.range).toEqual({ top: 0, left: 0, bottom: 3, right: 1 });
    expect(button('Name').title).toBe('Name: (Showing All)');
    expect(button('Score')).toBeTruthy();
    act(() => toggleAutoFilter(store));
    expect(sheet().autoFilter).toBeUndefined();
    expect(screen.queryByRole('button', { name: /^Name:/ })).toBeNull();
  });

  it('hides the rows a drop-down unticks, counts SUBTOTAL again, and undoes', async () => {
    const { store, sheet, total } = setup();
    act(() => toggleAutoFilter(store));
    act(() => {
      fireEvent.click(button('Name'));
    });
    const menu = screen.getByRole('menu', { name: 'Filter Name' });
    fireEvent.click(within(menu).getByLabelText('Abe'));
    await act(async () => {
      fireEvent.click(within(menu).getByRole('button', { name: 'OK' }));
      await Promise.resolve();
    });
    expect(screen.queryByRole('menu')).toBeNull();
    expect([...sheet().hiddenRows]).toEqual([2]);
    expect(total()).toBe(10);
    expect(button('Name').title).toMatch(/^Name: /);
    expect(button('Name').title).not.toBe('Name: (Showing All)');
    act(() => store.getState().undo());
    expect(sheet().hiddenRows.size).toBe(0);
    expect(total()).toBe(19);
  });

  it('clears the criteria and shows every row', async () => {
    const { store, sheet } = setup();
    act(() => toggleAutoFilter(store));
    act(() => {
      fireEvent.click(button('Name'));
    });
    fireEvent.click(screen.getByLabelText('Cleo'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'OK' }));
      await Promise.resolve();
    });
    expect(sheet().hiddenRows.has(1)).toBe(true);
    act(() => clearAutoFilter(store));
    expect(sheet().hiddenRows.size).toBe(0);
    expect(sheet().autoFilter?.columns).toEqual([]);
  });

  it('sorts the data from the drop-down', async () => {
    const { store } = setup();
    act(() => toggleAutoFilter(store));
    act(() => {
      fireEvent.click(button('Score'));
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Sort Largest to Smallest' }));
      await Promise.resolve();
    });
    const id = store.getState().activeSheet;
    expect([1, 2, 3].map((row) => store.getState().engine.getValue(id, row, 0))).toEqual([
      'Abe',
      'Cleo',
      'Bea',
    ]);
    expect(button('Score').title).toContain('Sorted Descending');
  });

  it('opens Custom AutoFilter and Top 10 AutoFilter for a column', () => {
    const { store } = setup();
    act(() => toggleAutoFilter(store));
    act(() =>
      store.getState().openDialog(CUSTOM_FILTER, JSON.stringify({ col: 1, preset: 'greaterThan' })),
    );
    expect(screen.getByRole('dialog', { name: 'Custom AutoFilter' }).textContent).toContain(
      'Score',
    );
    act(() => store.getState().openDialog(TOP10_FILTER, JSON.stringify({ col: 1 })));
    expect(screen.getByRole('dialog', { name: 'Top 10 AutoFilter' })).toBeTruthy();
  });

  it('turns on and off with Ctrl+Shift+L', () => {
    const { sheet } = setup();
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { code: 'KeyL', key: 'L', ctrlKey: true, shiftKey: true });
    expect(sheet().autoFilter).toBeDefined();
    fireEvent.keyDown(grid, { code: 'KeyL', key: 'L', ctrlKey: true, shiftKey: true });
    expect(sheet().autoFilter).toBeUndefined();
  });
});
