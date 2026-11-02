import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { getValue } from '../../shared/model/cells';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../../shared/store/store';

import { FIND_DIALOG } from './find';
import { FindReplaceDialog } from './FindReplaceDialog';

afterEach(cleanup);

function setup(tab: 'find' | 'replace') {
  const store = createSheetsStore();
  const sheet = activeSheetOf(store.getState());
  store.getState().transact('x', (tx) => {
    tx.setCell(sheet.id, 0, 0, 'red');
    tx.setCell(sheet.id, 3, 2, 'Red wine');
  });
  store.getState().openDialog(FIND_DIALOG, tab);
  render(
    <SheetsContext.Provider value={store}>
      <FindReplaceDialog onClose={() => store.getState().set({ dialog: null })} />
    </SheetsContext.Provider>,
  );
  fireEvent.change(screen.getByLabelText('Find what:'), { target: { value: 'red' } });
  return { store, sheet };
}

describe('Find and Replace dialog', () => {
  it('finds the next match and lists them all', async () => {
    const { store } = setup('find');
    fireEvent.click(screen.getByRole('button', { name: 'Find Next' }));
    await waitFor(() => expect(store.getState().selection.active).toEqual({ row: 3, col: 2 }));
    fireEvent.click(screen.getByRole('button', { name: 'Find All' }));
    await screen.findByText('2 cell(s) found');
    fireEvent.click(screen.getByRole('option', { name: /Red wine/ }));
    expect(store.getState().selection.active).toEqual({ row: 3, col: 2 });
  });

  it('says when nothing matches, with the options it was given', async () => {
    setup('find');
    fireEvent.click(screen.getByRole('button', { name: 'Options >>' }));
    fireEvent.click(screen.getByLabelText('Match entire cell contents'));
    fireEvent.click(screen.getByLabelText('Match case'));
    fireEvent.change(screen.getByLabelText('Find what:'), { target: { value: 'Red' } });
    fireEvent.click(screen.getByRole('button', { name: 'Find Next' }));
    expect(await screen.findByText(/couldn't find what you were looking for/)).toBeTruthy();
  });

  it('replaces all and says how many', async () => {
    const { sheet } = setup('replace');
    fireEvent.change(screen.getByLabelText('Replace with:'), { target: { value: 'blue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replace All' }));
    expect(await screen.findByText('All done. We made 2 replacements.')).toBeTruthy();
    expect(getValue(sheet, 3, 2)).toBe('blue wine');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.queryByText(/All done/)).toBeNull();
  });
});
