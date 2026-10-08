import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ALERT } from '../../shared/store/alert';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../../shared/store/store';

import { GO_TO_SPECIAL } from './find';
import { GoToDialog, GoToSpecialDialog } from './GoToDialogs';
import { NO_CELLS } from './goTo';

afterEach(cleanup);

function setup(Shown: typeof GoToDialog) {
  const store = createSheetsStore();
  const sheet = activeSheetOf(store.getState());
  store.getState().transact('x', (tx) => {
    tx.enter(sheet.id, 0, 0, '5');
    tx.enter(sheet.id, 1, 0, '=A1+1');
  });
  let closed = false;
  render(
    <SheetsContext.Provider value={store}>
      <Shown onClose={() => (closed = true)} />
    </SheetsContext.Provider>,
  );
  return { store, closed: () => closed };
}

describe('Go To', () => {
  it('goes to a typed reference', () => {
    const { store, closed } = setup(GoToDialog);
    fireEvent.change(screen.getByLabelText('Reference:'), { target: { value: 'D10' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(store.getState().selection.active).toEqual({ row: 9, col: 3 });
    expect(closed()).toBe(true);
  });

  it("says when a reference isn't valid and stays open", () => {
    const { closed } = setup(GoToDialog);
    fireEvent.change(screen.getByLabelText('Reference:'), { target: { value: 'not a ref' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByText("Reference isn't valid.")).toBeTruthy();
    expect(closed()).toBe(false);
  });

  it('opens Go To Special', () => {
    const { store } = setup(GoToDialog);
    fireEvent.click(screen.getByRole('button', { name: 'Special...' }));
    expect(store.getState().dialog).toBe(GO_TO_SPECIAL);
  });
});

describe('Go To Special dialog', () => {
  it('selects formulas', async () => {
    const { store, closed } = setup(GoToSpecialDialog);
    fireEvent.click(screen.getByLabelText('Formulas'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(closed()).toBe(true));
    expect(store.getState().selection.ranges).toEqual([{ top: 1, left: 0, bottom: 1, right: 0 }]);
  });

  it('says when no cells were found', async () => {
    const { store } = setup(GoToSpecialDialog);
    fireEvent.click(screen.getByLabelText('Formulas'));
    fireEvent.click(screen.getByLabelText('Numbers'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(store.getState().dialog).toBe(ALERT));
    expect(store.getState().dialogTarget).toBe(NO_CELLS);
  });
});
