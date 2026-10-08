import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { DUPLICATES_EXPAND, REMOVE_DUPLICATES, openRemoveDuplicates } from '../features/datatools';
import { ALERT } from '../shared/store/alert';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

/** A header over names in A and scores in B, Abe twice. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const rows = [
    ['Name', 'Score'],
    ['Abe', '9'],
    ['Cleo', '7'],
    ['Abe', '9'],
    ['Bea', '3'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(id, row, col, text)));
  });
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const names = () => [1, 2, 3, 4].map((row) => store.getState().engine.getValue(id, row, 0));
  return { store, names };
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });
}

describe('Data > Remove Duplicates', () => {
  it('removes repeated rows of the current region, says how many, and undoes', async () => {
    const { store, names } = setup();
    act(() => openRemoveDuplicates(store));
    expect(store.getState().dialog).toBe(REMOVE_DUPLICATES);
    await click('OK');
    expect(names()).toEqual(['Abe', 'Cleo', 'Bea', null]);
    expect(store.getState().dialog).toBe(ALERT);
    expect(store.getState().dialogTarget).toBe(
      '1 duplicate values found and removed; 3 unique values remain.',
    );
    act(() => store.getState().undo());
    expect(names()).toEqual(['Abe', 'Cleo', 'Abe', 'Bea']);
  });

  it('asks before taking in the cells next to a selected column', async () => {
    const { store, names } = setup();
    act(() => {
      store.getState().select({
        ranges: [{ top: 0, left: 0, bottom: 4, right: 0 }],
        active: { row: 0, col: 0 },
        activeRange: 0,
        anchor: { row: 0, col: 0 },
      });
      openRemoveDuplicates(store);
    });
    expect(store.getState().dialog).toBe(DUPLICATES_EXPAND);
    fireEvent.click(screen.getByLabelText('Continue with the current selection'));
    await click('Remove Duplicates...');
    expect(store.getState().dialog).toBe(REMOVE_DUPLICATES);
    await click('OK');
    expect(names()).toEqual(['Abe', 'Cleo', 'Bea', null]);
  });

  it('says when an empty cell has nothing around it', () => {
    const { store } = setup();
    act(() => {
      store.getState().select({
        ranges: [{ top: 9, left: 9, bottom: 9, right: 9 }],
        active: { row: 9, col: 9 },
        activeRange: 0,
        anchor: { row: 9, col: 9 },
      });
      openRemoveDuplicates(store);
    });
    expect(store.getState().dialog).toBe(ALERT);
  });
});
