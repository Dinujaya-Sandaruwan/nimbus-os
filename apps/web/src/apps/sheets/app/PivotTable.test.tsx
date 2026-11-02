import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  applyRecommendation,
  draftPivot,
  insertRecommendedPivot,
  PivotTableButton,
  RecommendedPivotsButton,
  recommendPivots,
} from '../features/pivot';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { SheetGrid } from './SheetGrid';

beforeAll(() => {
  // The filter menu drops down in a Popover, which jsdom has no ResizeObserver for.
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

describe('PivotTable drop-downs on the grid', () => {
  it('filters a row field from its caption’s button', async () => {
    const { store, value } = setup();
    const draft = draftPivot(store);
    if ('error' in draft) throw new Error(draft.error);
    const [first] = recommendPivots(draft.made.cache);
    if (!first) throw new Error('no recommendation');
    insertRecommendedPivot(store, draft.source, applyRecommendation(draft.made.table, first));
    store.getState().set({ viewport: { width: 640, height: 400 } });
    render(
      <SheetsContext.Provider value={store}>
        <SheetGrid />
      </SheetsContext.Provider>,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Region filter' }));
      await Promise.resolve();
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'West' }));
    await click('OK');
    expect([value(3, 0), value(4, 0)]).toEqual(['East', 'Grand Total']);
    expect(value(4, 1)).toBe(30);
  });
});
