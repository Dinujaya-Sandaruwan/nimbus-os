import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { PivotTableButton, RecommendedPivotsButton } from '../features/pivot';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';

afterEach(cleanup);

/** Regions and sales under a header: East twice, then West. */
function setup() {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  const rows = [
    ['Region', 'Sales'],
    ['East', '10'],
    ['East', '20'],
    ['West', '30'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(id, row, col, text)));
  });
  store.getState().select(cellSelection(1, 0));
  render(
    <SheetsContext.Provider value={store}>
      <PivotTableButton />
      <RecommendedPivotsButton />
      <DialogHost />
      <PaneHost />
    </SheetsContext.Provider>,
  );
  const sheet = () => activeSheetOf(store.getState());
  const value = (row: number, col: number) =>
    store.getState().engine.getValue(sheet().id, row, col);
  return { store, id, sheet, value };
}

async function click(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });
}

describe('Insert > PivotTable', () => {
  it('creates an empty table on a new sheet and builds it from the Fields pane', async () => {
    const { store, id, sheet, value } = setup();
    await click('PivotTable');
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Table/Range:' }).value).toBe(
      'Sheet1!$A$1:$B$4',
    );
    await click('OK');
    expect(store.getState().dialog).toBeNull();
    expect(sheet().id).not.toBe(id);
    expect(sheet().pivotTables).toHaveLength(1);
    expect(screen.getByText('PivotTable Fields')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Region' }));
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('checkbox', { name: 'Sales' }));
      await Promise.resolve();
    });
    expect([value(3, 0), value(3, 1)]).toEqual(['East', 30]);
    expect([value(5, 0), value(5, 1)]).toEqual(['Grand Total', 60]);
  });

  it('puts a recommended layout on a new sheet', async () => {
    const { store, id, sheet, value } = setup();
    await click('Recommended PivotTables');
    expect(screen.getByRole('listbox', { name: 'Recommendations' })).toBeTruthy();
    await click('OK');
    expect(store.getState().dialog).toBeNull();
    expect(sheet().id).not.toBe(id);
    expect([value(3, 0), value(3, 1)]).toEqual(['East', 30]);
  });
});
