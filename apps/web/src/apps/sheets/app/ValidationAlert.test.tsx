import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { cellRange } from '../shared/model/address';
import { getCell } from '../shared/model/cells';
import { createValidation, type DataValidation } from '../shared/model/validation';
import { startEdit } from '../shared/store/editing';
import { finishEdit } from '../shared/store/editKeys';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';
import { SheetGrid } from './SheetGrid';

afterEach(cleanup);

const down = { key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };

/** A1 allows whole numbers 1 to 5, raising `errorStyle`'s alert. */
function setup(rule: Partial<DataValidation> = {}) {
  const store = createSheetsStore();
  const id = store.getState().activeSheet;
  store.getState().transact('Data Validation', (tx) =>
    tx.updateSheet(id, {
      validations: [
        {
          ...createValidation([cellRange(0, 0)]),
          type: 'whole',
          operator: 'between',
          formula1: '1',
          formula2: '5',
          ...rule,
        },
      ],
    }),
  );
  store.getState().set({ viewport: { width: 640, height: 400 } });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGrid />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const type = (text: string) => {
    let done = false;
    act(() => {
      startEdit(store, { text });
      done = finishEdit(store, down);
    });
    return done;
  };
  const value = () => getCell(activeSheetOf(store.getState()), 0, 0)?.value;
  return { store, type, value };
}

const click = (name: string) =>
  act(() => {
    fireEvent.click(screen.getByRole('button', { name }));
  });

describe('Data Validation on entry', () => {
  it('lets a value that passes go in', () => {
    const { store, type, value } = setup();
    expect(type('3')).toBe(true);
    expect(value()).toBe(3);
    expect(store.getState().selection.active).toEqual({ row: 1, col: 0 });
  });

  it('stops a value that breaks the rule, and Retry goes back to it', () => {
    const { store, type, value } = setup({ error: 'One to five, please' });
    expect(type('9')).toBe(false);
    expect(screen.getByRole('alert').textContent).toContain('One to five, please');
    click('Retry');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(store.getState().edit).toMatchObject({ text: '9', selStart: 0, selEnd: 1 });
    expect(value()).toBeUndefined();
  });

  it('drops the value on Cancel', () => {
    const { store, type, value } = setup();
    type('9');
    click('Cancel');
    expect(store.getState().edit).toBeNull();
    expect(value()).toBeUndefined();
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
  });

  it('keeps the value on a warning’s Yes and moves on', () => {
    const { store, type, value } = setup({ errorStyle: 'warning' });
    type('9');
    expect(screen.getByRole('alert').textContent).toContain('Continue?');
    click('Yes');
    expect(value()).toBe(9);
    expect(store.getState().selection.active).toEqual({ row: 1, col: 0 });
  });

  it('checks a formula’s result, and lets anything in with the alert off', () => {
    const first = setup();
    expect(first.type('=2*4')).toBe(false);
    cleanup();
    const second = setup({ showErrorMessage: false });
    expect(second.type('9')).toBe(true);
    expect(second.value()).toBe(9);
  });
});
