import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ONE_COLUMN_MESSAGE, TEXT_REPLACE, openTextToColumns } from '../features/datatools';
import { ALERT } from '../shared/store/alert';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

/** "last,first" names in A1:A2, and `b1` in B1 when given. */
function setup(b1?: string) {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    tx.enter(id, 0, 0, 'Lovelace,Ada');
    tx.enter(id, 1, 0, 'Turing,Alan');
    if (b1) tx.enter(id, 0, 1, b1);
  });
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const cell = (row: number, col: number) => store.getState().engine.getValue(id, row, col);
  return { store, cell };
}

async function click(name: string | RegExp) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });
}

/** Opens the wizard, ticks Comma on step 2 and presses Finish. */
async function splitOnCommas(store: ReturnType<typeof setup>['store']) {
  act(() => openTextToColumns(store));
  await click(/^Next/);
  fireEvent.click(screen.getByLabelText('Comma'));
  await click('Finish');
}

describe('Data > Text to Columns', () => {
  it('splits the active cell’s column at commas, undoably', async () => {
    const { store, cell } = setup();
    await splitOnCommas(store);
    expect([cell(0, 0), cell(0, 1), cell(1, 0), cell(1, 1)]).toEqual([
      'Lovelace',
      'Ada',
      'Turing',
      'Alan',
    ]);
    act(() => store.getState().undo());
    expect(cell(0, 0)).toBe('Lovelace,Ada');
  });

  it('asks before writing over cells that hold something', async () => {
    const { store, cell } = setup('Keep');
    await splitOnCommas(store);
    expect(store.getState().dialog).toBe(TEXT_REPLACE);
    await click('Cancel');
    expect(cell(0, 1)).toBe('Keep');
    await splitOnCommas(store);
    await click('OK');
    expect(cell(0, 1)).toBe('Ada');
  });

  it('refuses more than one column', () => {
    const { store } = setup();
    act(() => {
      store.getState().select({
        ranges: [{ top: 0, left: 0, bottom: 1, right: 1 }],
        active: { row: 0, col: 0 },
        activeRange: 0,
        anchor: { row: 0, col: 0 },
      });
      openTextToColumns(store);
    });
    expect(store.getState().dialog).toBe(ALERT);
    expect(store.getState().dialogTarget).toBe(ONE_COLUMN_MESSAGE);
  });
});
