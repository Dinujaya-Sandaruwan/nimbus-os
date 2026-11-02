import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { findMenu } from '../features/find/findMenu';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const sheet = activeSheetOf(store.getState());
  act(() => store.getState().transact('Typing', (tx) => tx.enter(sheet.id, 4, 1, '=1+1')));
  return { store, grid: screen.getByRole('grid') };
}

describe('Find & Select on the grid', () => {
  it('opens Replace with Ctrl+H and Go To with F5', () => {
    const { grid } = setup();
    fireEvent.keyDown(grid, { key: 'h', code: 'KeyH', ctrlKey: true });
    expect(screen.getByRole('dialog', { name: 'Find and Replace' })).toBeTruthy();
    expect(screen.getByLabelText('Replace with:')).toBeTruthy();
    fireEvent.keyDown(grid, { key: 'F5', code: 'F5' });
    expect(screen.getByRole('dialog', { name: 'Go To' })).toBeTruthy();
  });

  it("selects formulas from Find & Select's menu", () => {
    const { store } = setup();
    const formulas = findMenu(store).find(
      (entry) => 'label' in entry && entry.label === 'Formulas',
    );
    act(() => {
      if (formulas && 'onSelect' in formulas) formulas.onSelect?.();
    });
    expect(store.getState().selection.ranges).toEqual([{ top: 4, left: 1, bottom: 4, right: 1 }]);
  });
});
