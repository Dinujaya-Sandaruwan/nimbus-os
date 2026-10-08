import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { openDataValidation } from '../features/validation';
import { cellRange } from '../shared/model/address';
import { createValidation } from '../shared/model/validation';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

function setup() {
  const store = createSheetsStore();
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  const select = (top: number, left: number, bottom: number, right: number) => {
    const range = { top, left, bottom, right };
    store.getState().select({
      ranges: [range],
      active: { row: top, col: left },
      activeRange: 0,
      anchor: { row: top, col: left },
    });
  };
  const sheet = () => activeSheetOf(store.getState());
  return { store, select, sheet };
}

const click = async (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await Promise.resolve();
  });

const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('Data > Data Validation', () => {
  it('sets a rule on the selection, and undoes it', async () => {
    const { store, select, sheet } = setup();
    select(1, 1, 4, 1);
    act(() => openDataValidation(store));
    expect(screen.getByRole('dialog', { name: 'Data Validation' })).toBeTruthy();
    change('Allow:', 'whole');
    change('Data:', 'greaterThan');
    change('Minimum:', '10');
    await click('OK');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sheet().validations ?? []).toHaveLength(1);
    expect(sheet().validations?.[0]).toMatchObject({
      type: 'whole',
      operator: 'greaterThan',
      formula1: '10',
      ranges: [{ top: 1, left: 1, bottom: 4, right: 1 }],
    });
    act(() => store.getState().undo());
    expect(sheet().validations ?? []).toHaveLength(0);
  });

  it('opens on the rule a cell has', () => {
    const { store, select } = setup();
    const id = store.getState().activeSheet;
    store.getState().transact('Data Validation', (tx) =>
      tx.updateSheet(id, {
        validations: [
          {
            ...createValidation([cellRange(1, 1)]),
            type: 'whole',
            operator: 'between',
            formula1: '1',
            formula2: '5',
          },
        ],
      }),
    );
    select(1, 1, 1, 1);
    act(() => openDataValidation(store));
    expect(screen.getByLabelText('Allow:')).toHaveProperty('value', 'whole');
    expect(screen.getByLabelText('Minimum:')).toHaveProperty('value', '1');
  });

  it('asks before extending a rule to cells without one', async () => {
    const { store, select, sheet } = setup();
    const id = store.getState().activeSheet;
    store.getState().transact('Data Validation', (tx) =>
      tx.updateSheet(id, {
        validations: [
          { ...createValidation([cellRange(1, 1)]), type: 'decimal', formula1: '0', formula2: '9' },
        ],
      }),
    );
    select(1, 1, 3, 1);
    act(() => openDataValidation(store));
    expect(screen.getByRole('alert').textContent).toContain('without Data Validation settings');
    await click('Yes');
    await click('OK');
    expect(sheet().validations ?? []).toHaveLength(1);
    expect(sheet().validations?.[0]?.ranges).toEqual([{ top: 1, left: 1, bottom: 3, right: 1 }]);
  });

  it('asks before erasing several rules, and leaves them on No', async () => {
    const { store, select, sheet } = setup();
    const id = store.getState().activeSheet;
    store.getState().transact('Data Validation', (tx) =>
      tx.updateSheet(id, {
        validations: [
          { ...createValidation([cellRange(1, 1)]), type: 'whole', formula1: '0', formula2: '9' },
          {
            ...createValidation([cellRange(2, 1)]),
            type: 'textLength',
            formula1: '0',
            formula2: '9',
          },
        ],
      }),
    );
    select(1, 1, 2, 1);
    act(() => openDataValidation(store));
    expect(screen.getByRole('alert').textContent).toContain('more than one type of validation');
    await click('No');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sheet().validations ?? []).toHaveLength(2);
  });
});
