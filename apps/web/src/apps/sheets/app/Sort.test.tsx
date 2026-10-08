import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { NO_RANGE_MESSAGE, openSortDialog, quickSort } from '../features/sort';
import type { RangeRef } from '../shared/model/address';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

const select = (store: ReturnType<typeof createSheetsStore>, range: RangeRef) =>
  store.getState().set({
    selection: {
      active: { row: range.top, col: range.left },
      ranges: [range],
      activeRange: 0,
      anchor: { row: range.top, col: range.left },
    },
  });

/** A sheet of names and scores under a bold header, with the dialog host. */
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
    tx.patchStyle(id, [{ top: 0, left: 0, bottom: 0, right: 1 }], { bold: true });
  });
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const column = (col: number) =>
    [1, 2, 3].map((row) => store.getState().engine.getValue(id, row, col));
  return { store, column };
}

describe('Data > Sort', () => {
  it('sorts the current region under its header from one cell, undoably', () => {
    const { store, column } = setup();
    select(store, { top: 1, left: 1, bottom: 1, right: 1 });
    act(() => quickSort(store, 'descending'));
    expect(column(0)).toEqual(['Abe', 'Cleo', 'Bea']);
    expect(column(1)).toEqual([9, 7, 3]);
    act(() => store.getState().undo());
    expect(column(0)).toEqual(['Cleo', 'Abe', 'Bea']);
  });

  it('asks whether to take in the data beside a selected column', () => {
    const { store, column } = setup();
    select(store, { top: 1, left: 0, bottom: 3, right: 0 });
    act(() => quickSort(store, 'ascending'));
    const dialog = screen.getByRole('dialog', { name: 'Sort Warning' });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Sort…' }));
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(column(0)).toEqual(['Abe', 'Bea', 'Cleo']);
    expect(column(1)).toEqual([9, 3, 7]);
  });

  it('opens the Sort dialog on the region, its header guessed', () => {
    const { store } = setup();
    select(store, { top: 2, left: 0, bottom: 2, right: 0 });
    act(() => openSortDialog(store));
    const dialog = screen.getByRole('dialog', { name: 'Sort' });
    expect(within(dialog).getByRole('checkbox', { name: 'My data has headers' })).toHaveProperty(
      'checked',
      true,
    );
  });

  it('says why an empty cell has nothing to sort', () => {
    const { store } = setup();
    select(store, { top: 10, left: 10, bottom: 10, right: 10 });
    act(() => quickSort(store, 'ascending'));
    expect(screen.getByRole('dialog').textContent).toContain(NO_RANGE_MESSAGE);
  });
});
