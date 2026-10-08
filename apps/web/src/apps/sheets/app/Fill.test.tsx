import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SERIES_DIALOG } from '../features/fill/fill';
import { getValue } from '../shared/model/cells';
import { rangeSelection } from '../shared/store/selection';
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
  act(() => store.getState().transact('Typing', (tx) => tx.enter(sheet().id, 0, 0, '2')));
  return { store, sheet, grid: screen.getByRole('grid') };
}

describe('Fill on the grid', () => {
  it('copies the top cell down with Ctrl+D', () => {
    const { store, sheet, grid } = setup();
    act(() => store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 2, right: 0 })));
    fireEvent.keyDown(grid, { key: 'd', code: 'KeyD', ctrlKey: true });
    expect(getValue(sheet(), 2, 0)).toBe(2);
  });

  it('fills a series from the Series dialog', async () => {
    const { store, sheet } = setup();
    act(() => {
      store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 3, right: 0 }));
      store.getState().openDialog(SERIES_DIALOG);
    });
    const dialog = screen.getByRole('dialog', { name: 'Series' });
    expect(screen.getByLabelText('Columns')).toHaveProperty('checked', true);
    fireEvent.click(screen.getByLabelText('Growth'));
    fireEvent.change(screen.getByLabelText('Step value:'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(dialog.isConnected).toBe(false));
    expect(getValue(sheet(), 3, 0)).toBe(54);
  });

  it('says when the step is not a number', () => {
    const { store } = setup();
    act(() => store.getState().openDialog(SERIES_DIALOG));
    fireEvent.change(screen.getByLabelText('Step value:'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toContain('step value');
  });
});
