import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { cellRange } from '../shared/model/address';
import { createValidation, type DataValidation } from '../shared/model/validation';
import { cellSelection } from '../shared/store/selection';
import { createSheetsStore, SheetsContext } from '../shared/store/store';

import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

/** B2 holds `rule`; the grid shows A1 selected. */
function setup(rule: Partial<DataValidation>) {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store
    .getState()
    .transact('Data Validation', (tx) =>
      tx.updateSheet(id, { validations: [{ ...createValidation([cellRange(1, 1)]), ...rule }] }),
    );
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
    </SheetsContext.Provider>,
  );
  const select = (row: number, col: number) =>
    act(() => store.getState().select(cellSelection(row, col)));
  return { store, select };
}

describe('Data Validation in the grid', () => {
  it('shows the input message beside the selected cell', () => {
    const { select } = setup({ promptTitle: 'Quantity', prompt: 'One to five' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    select(1, 1);
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('QuantityOne to five');
    select(2, 1);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('shows none with the message turned off', () => {
    const { select } = setup({ prompt: 'Hidden', showInputMessage: false });
    select(1, 1);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
