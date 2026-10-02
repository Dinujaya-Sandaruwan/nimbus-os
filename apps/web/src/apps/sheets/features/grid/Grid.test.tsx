import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createWorkbook } from '../../shared/model/workbook';
import { createSheetsStore, SheetsContext, type SheetsStore } from '../../shared/store/store';

import { Grid } from './Grid';

afterEach(cleanup);

function renderGrid(store: SheetsStore) {
  store.getState().set({ viewport: { width: 800, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <Grid />
    </SheetsContext.Provider>,
  );
  return screen.getByRole('grid');
}

describe('Grid', () => {
  it('shows column letters, row numbers and cell values', () => {
    const store = createSheetsStore();
    const { activeSheet } = store.getState();
    store.getState().transact('Typing', (tx) => {
      tx.enter(activeSheet, 0, 0, 'Total');
      tx.enter(activeSheet, 1, 1, '=2*21');
    });
    const grid = renderGrid(store);
    expect(screen.getByText('A')).toBeTruthy();
    expect(screen.getByText('M')).toBeTruthy();
    expect(screen.getByText('20')).toBeTruthy();
    expect(grid.textContent).toContain('Total');
    expect(grid.textContent).toContain('42');
  });

  it('redraws only the row that changed', () => {
    const store = createSheetsStore();
    const { activeSheet } = store.getState();
    const grid = renderGrid(store);
    const before = grid.querySelector('[data-row="5"]');
    const other = grid.querySelector('[data-row="6"]')?.innerHTML;
    act(() => store.getState().transact('Typing', (tx) => tx.enter(activeSheet, 5, 0, 'x')));
    expect(grid.querySelector('[data-row="5"]')).toBe(before);
    expect(grid.querySelector('[data-row="5"]')?.textContent).toBe('x');
    expect(grid.querySelector('[data-row="6"]')?.innerHTML).toBe(other);
  });

  it('draws only the rows showing of a 100,000-row sheet', () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0]!;
    for (let row = 0; row < 100_000; row++) putCell(sheet, row, 0, { value: row });
    const store = createSheetsStore(workbook);
    const grid = renderGrid(store);
    const drawn = grid.querySelectorAll('[data-row]').length;
    expect(drawn).toBeGreaterThan(19);
    expect(drawn).toBeLessThan(100);
    act(() => store.getState().scrollTo(0, 50_000 * 20));
    expect(grid.textContent).toContain('50000');
    expect(grid.querySelectorAll('[data-row]').length).toBeLessThan(100);
  });

  it('scrolls to row 1,048,576 and column XFD', () => {
    const store = createSheetsStore();
    renderGrid(store);
    act(() => {
      store.getState().reveal(1_048_575, 16_383);
    });
    expect(screen.getByText('1048576')).toBeTruthy();
    expect(screen.getByText('XFD')).toBeTruthy();
  });

  it('merges cells into one, showing the top-left value', () => {
    const store = createSheetsStore();
    const { activeSheet } = store.getState();
    store.getState().transact('Merge', (tx) => {
      tx.enter(activeSheet, 0, 0, 'Merged');
      tx.setMerges(activeSheet, [{ top: 0, left: 0, bottom: 1, right: 2 }]);
    });
    const grid = renderGrid(store);
    const merge = grid.querySelector<HTMLElement>('[data-merge="0:0"]')!;
    expect(merge.style.width).toBe('192px');
    expect(merge.style.height).toBe('40px');
    expect(merge.textContent).toBe('Merged');
  });
});
