import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ADVANCED_FILTER, clearAutoFilter } from '../features/filter';
import { nameIn } from '../shared/model/workbook';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

/** Names and scores in A1:B4, a criteria range in D1:D2 asking for scores over 5. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const cells = [
    ['Name', 'Score', '', 'Score'],
    ['Cleo', '7', '', '>5'],
    ['Abe', '9'],
    ['Bea', '3'],
  ];
  store.getState().transact('Typing', (tx) => {
    cells.forEach((row, r) => row.forEach((text, c) => text && tx.enter(id, r, c, text)));
  });
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const value = (row: number, col: number) => store.getState().engine.getValue(id, row, col);
  return { store, id, sheet, value };
}

const type = (label: string, text: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } });

async function ok() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await Promise.resolve();
  });
}

describe('Data > Advanced', () => {
  it('opens on the current region and hides the records that fail, undoably, until Clear', async () => {
    const { store, id, sheet } = setup();
    act(() => store.getState().openDialog(ADVANCED_FILTER));
    expect(screen.getByLabelText('List range:')).toHaveProperty('value', '$A$1:$B$4');
    type('Criteria range:', 'D1:D2');
    await ok();
    expect(store.getState().dialog).toBeNull();
    expect([...sheet().hiddenRows]).toEqual([3]);
    expect([...(sheet().filteredRows ?? [])]).toEqual([3]);
    const { workbook } = store.getState().engine;
    expect(nameIn(workbook, 'Criteria', id)?.formula).toBe('Sheet1!$D$1:$D$2');
    expect(nameIn(workbook, '_FilterDatabase', id)?.hidden).toBe(true);
    act(() => store.getState().undo());
    expect(sheet().hiddenRows.size).toBe(0);
    act(() => store.getState().redo());
    expect(sheet().hiddenRows.size).toBe(1);
    act(() => clearAutoFilter(store));
    expect(sheet().hiddenRows.size).toBe(0);
    expect(sheet().filteredRows).toBeUndefined();
  });

  it('copies the passing records under a new header and names it Extract', async () => {
    const { store, id, value } = setup();
    act(() => store.getState().openDialog(ADVANCED_FILTER));
    type('Criteria range:', 'D1:D2');
    fireEvent.click(screen.getByLabelText('Copy to another location'));
    type('Copy to:', 'F1');
    await ok();
    expect([0, 1, 2].map((row) => value(row, 5))).toEqual(['Name', 'Cleo', 'Abe']);
    expect(value(2, 6)).toBe(9);
    expect(nameIn(store.getState().engine.workbook, 'Extract', id)?.formula).toBe(
      'Sheet1!$F$1:$G$3',
    );
  });

  it('says why when the list has no records', async () => {
    const { store } = setup();
    act(() => store.getState().openDialog(ADVANCED_FILTER));
    type('List range:', 'A1:B1');
    await ok();
    expect(store.getState().dialogTarget).toContain('at least two rows');
  });
});
