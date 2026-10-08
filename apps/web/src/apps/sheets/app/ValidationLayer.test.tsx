import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { cellRange } from '../shared/model/address';
import { createValidation, type DataValidation } from '../shared/model/validation';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';
import { getCell } from '../shared/model/cells';

import { SheetGrid } from './SheetGrid';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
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

  it('picks a value from a List rule’s drop-down, and undoes it', () => {
    const { store, select } = setup({ type: 'list', formula1: '"Red,Green,Blue"' });
    select(1, 1);
    const arrow = screen.getByRole('button', { name: 'Pick from the list' });
    fireEvent.click(arrow);
    const list = screen.getByRole('listbox', { name: 'List' });
    expect(
      within(list)
        .getAllByRole('option')
        .map((item) => item.textContent),
    ).toEqual(['Red', 'Green', 'Blue']);
    fireEvent.click(within(list).getByText('Green'));
    expect(screen.queryByRole('listbox')).toBeNull();
    const value = () => getCell(activeSheetOf(store.getState()), 1, 1)?.value;
    expect(value()).toBe('Green');
    act(() => store.getState().undo());
    expect(value()).toBeUndefined();
  });

  it('opens the list with Alt+Down, and has no arrow with the drop-down off', () => {
    const { select } = setup({ type: 'list', formula1: '"Yes,No"' });
    select(1, 1);
    fireEvent.keyDown(screen.getByRole('grid'), {
      key: 'ArrowDown',
      code: 'ArrowDown',
      altKey: true,
    });
    expect(screen.getByRole('listbox')).toBeTruthy();
    select(0, 0);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pick from the list' })).toBeNull();
    cleanup();
    setup({ type: 'list', formula1: '"Yes,No"', inCellDropdown: false }).select(1, 1);
    expect(screen.queryByRole('button', { name: 'Pick from the list' })).toBeNull();
  });
});
