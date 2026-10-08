import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { OUTLINE_GROUP, OutlineRibbonGroup } from '../features/outline';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

/** Regions and sales under a header: East twice, then West. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const rows = [
    ['Region', 'Sales'],
    ['East', '1'],
    ['East', '2'],
    ['West', '4'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(id, row, col, text)));
  });
  store.getState().select(cellSelection(1, 0));
  render(
    <SheetsContext.Provider value={store}>
      <OutlineRibbonGroup />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const value = (row: number, col: number) => store.getState().engine.getValue(id, row, col);
  return { store, sheet, value };
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });
}

describe('Data > Outline', () => {
  it('subtotals the list around the selection from the Subtotal dialog', async () => {
    const { store, sheet, value } = setup();
    await click('Subtotal');
    expect(screen.getByText('At each change in:')).toBeTruthy();
    await click('OK');
    expect(store.getState().dialog).toBeNull();
    expect([value(3, 0), value(3, 1)]).toEqual(['East Total', 3]);
    expect([value(6, 0), value(6, 1)]).toEqual(['Grand Total', 7]);
    expect(sheet().outline?.rows.get(1)).toBe(2);
  });

  it('asks whether a range of cells groups rows or columns', async () => {
    const { store, sheet } = setup();
    await click('Group');
    expect(store.getState().dialog).toBe(OUTLINE_GROUP);
    fireEvent.click(screen.getByLabelText('Columns'));
    await click('OK');
    expect([...(sheet().outline?.cols ?? [])]).toEqual([[0, 1]]);
    await click('Ungroup');
    fireEvent.click(screen.getByLabelText('Columns'));
    await click('OK');
    expect(sheet().outline).toBeUndefined();
  });

  it('sets where summaries go from the group’s Settings launcher', async () => {
    const { sheet } = setup();
    await click('Outline Settings');
    fireEvent.click(screen.getByLabelText('Summary rows below detail'));
    await click('OK');
    expect(sheet().outline?.summaryBelow).toBe(false);
  });
});
