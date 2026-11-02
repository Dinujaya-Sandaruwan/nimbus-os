import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { getValue } from '../shared/model/cells';
import { cellSelection } from '../shared/store/selection';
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
  const sheet = () => activeSheetOf(store.getState());
  act(() =>
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheet().id, 0, 0, 'a');
      tx.enter(sheet().id, 0, 1, 'b');
    }),
  );
  act(() => store.getState().select(cellSelection(0, 0)));
  return { store, sheet, grid: screen.getByRole('grid') };
}

describe('the Insert and Delete dialogs', () => {
  it('opens Insert with Ctrl++ and shifts cells right', () => {
    const { sheet, grid } = setup();
    fireEvent.keyDown(grid, { key: '+', code: 'Equal', ctrlKey: true, shiftKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Insert' });
    expect(screen.getByLabelText('Shift cells down')).toHaveProperty('checked', true);
    fireEvent.click(screen.getByLabelText('Shift cells right'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(dialog.isConnected).toBe(false);
    expect(getValue(sheet(), 0, 0)).toBeNull();
    expect(getValue(sheet(), 0, 1)).toBe('a');
    expect(getValue(sheet(), 0, 2)).toBe('b');
  });

  it('opens Delete with Ctrl+- and deletes the entire column', () => {
    const { sheet, grid } = setup();
    fireEvent.keyDown(grid, { key: '-', code: 'Minus', ctrlKey: true });
    fireEvent.click(screen.getByLabelText('Entire column'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(getValue(sheet(), 0, 0)).toBe('b');
  });
});
