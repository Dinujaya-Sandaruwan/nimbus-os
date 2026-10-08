import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { GOAL_SEEK, INVALID_VALUE, SINGLE_CELL } from '../features/whatIf/commands';
import { INPUT_NOT_VALID } from '../features/whatIf/dataTable';
import { DATA_TABLE, useDataTables } from '../features/whatIf/dataTableCommands';
import { MUST_CONTAIN_FORMULA } from '../features/whatIf/goalSeek';
import { DEFAULT_PERMISSIONS } from '../shared/model/protection';
import { PART_OF_DATA_TABLE } from '../shared/model/whatIf';
import { ALERT } from '../shared/store/alert';
import { startEdit } from '../shared/store/editing';
import { cellSelection } from '../shared/store/selection';
import { activeSheetOf, createSheetsStore, SheetsContext } from '../shared/store/store';

import { DialogHost } from './DialogHost';

afterEach(cleanup);

/** A1 holds 2 and B1 =A1*3, with B1 active, and Goal Seek open. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    tx.enter(sheetId, 0, 0, '2');
    tx.enter(sheetId, 0, 1, '=A1*3');
  });
  store.getState().select(cellSelection(0, 1));
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  act(() => store.getState().openDialog(GOAL_SEEK));
  const value = (row: number, col: number) => store.getState().engine.getValue(sheetId, row, col);
  return { store, sheetId, value };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('Data > What-If Analysis > Goal Seek', () => {
  it('finds the value, keeps it on OK, and Undo takes it back', async () => {
    const { store, value } = setup();
    expect(screen.getByLabelText('Set cell:')).toHaveProperty('value', '$B$1');
    type('To value:', '30');
    type('By changing cell:', 'A1');
    click('OK');
    await screen.findByText(/found a solution/);
    expect(screen.getAllByText('30')).toHaveLength(2);
    click('OK');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(value(0, 0)).toBeCloseTo(10, 6);
    expect(store.getState().undoLabel).toBe('Goal Seek');
    act(() => store.getState().undo());
    expect(value(0, 0)).toBe(2);
    expect(value(0, 1)).toBe(6);
  });

  it('puts the changing cell back on Cancel', async () => {
    const { store, value } = setup();
    const undoLabel = store.getState().undoLabel;
    type('To value:', '30');
    type('By changing cell:', '$A$1');
    click('OK');
    await screen.findByText(/found a solution/);
    click('Cancel');
    expect(value(0, 0)).toBe(2);
    expect(store.getState().undoLabel).toBe(undoLabel);
  });

  it('refuses boxes Excel refuses', () => {
    setup();
    type('To value:', 'lots');
    type('By changing cell:', 'A1');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(INVALID_VALUE);
    type('To value:', '30');
    type('By changing cell:', 'A1:A2');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(SINGLE_CELL);
    type('Set cell:', 'A1');
    type('By changing cell:', 'B2');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(MUST_CONTAIN_FORMULA);
  });

  it('writes cells selected into the reference box with the keyboard', () => {
    const { store } = setup();
    fireEvent.focus(screen.getByLabelText('By changing cell:'));
    act(() => store.getState().select(cellSelection(4, 2)));
    expect(screen.getByLabelText('By changing cell:')).toHaveProperty('value', '$C$5');
  });

  it('pauses and steps', async () => {
    const { value } = setup();
    type('To value:', '30');
    type('By changing cell:', 'A1');
    click('OK');
    click('Pause');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDefined();
    click('Step');
    expect(screen.getByRole('status').textContent).toMatch(/Iteration #1/);
    click('Continue');
    await screen.findByText(/found a solution/);
    click('OK');
    expect(value(0, 0)).toBeCloseTo(10, 6);
  });

  it('won’t change a locked cell on a protected sheet', async () => {
    const { store, value } = setup();
    act(() => {
      activeSheetOf(store.getState()).protection = { allow: { ...DEFAULT_PERMISSIONS } };
    });
    type('To value:', '30');
    type('By changing cell:', 'A1');
    click('OK');
    await waitFor(() => expect(store.getState().dialog).toBe(ALERT));
    expect(value(0, 0)).toBe(2);
  });
});

/** A3:B5 selected: A1 the input, B3 =A1*10, and 2 and 3 down A4:A5; Data Table open. */
function tableSetup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    tx.enter(sheetId, 0, 0, '1');
    tx.enter(sheetId, 2, 1, '=A1*10');
    tx.enter(sheetId, 3, 0, '2');
    tx.enter(sheetId, 4, 0, '3');
  });
  store
    .getState()
    .select({ ...cellSelection(2, 0), ranges: [{ top: 2, left: 0, bottom: 4, right: 1 }] });
  render(
    <SheetsContext.Provider value={store}>
      <SheetGridHooks />
      <DialogHost />
    </SheetsContext.Provider>,
  );
  act(() => store.getState().openDialog(DATA_TABLE));
  const value = (row: number, col: number) => store.getState().engine.getValue(sheetId, row, col);
  return { store, sheetId, value };
}

/** What the grid mounts to keep data tables up to date. */
function SheetGridHooks() {
  useDataTables();
  return null;
}

describe('Data > What-If Analysis > Data Table', () => {
  it('fills results in, keeps them up to date, and Undo takes the table away', async () => {
    const { store, sheetId, value } = tableSetup();
    type('Column input cell:', 'A1');
    click('OK');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect([value(3, 1), value(4, 1)]).toEqual([20, 30]);
    expect(value(0, 0)).toBe(1);
    expect(activeSheetOf(store.getState()).dataTables).toHaveLength(1);
    act(() => store.getState().transact('Typing', (tx) => tx.enter(sheetId, 3, 0, '5')));
    await waitFor(() => expect(value(3, 1)).toBe(50));
    act(() => store.getState().undo());
    await waitFor(() => expect(value(3, 1)).toBe(20));
    act(() => store.getState().undo());
    expect(value(3, 1)).toBeNull();
    expect(activeSheetOf(store.getState()).dataTables).toBeUndefined();
  });

  it('won’t let a result cell be typed in', () => {
    const { store } = tableSetup();
    type('Column input cell:', 'A1');
    click('OK');
    act(() => store.getState().select(cellSelection(3, 1)));
    expect(startEdit(store)).toBe(false);
    expect(store.getState().dialogTarget).toBe(PART_OF_DATA_TABLE);
  });

  it('refuses an input cell that isn’t one, or none', () => {
    tableSetup();
    type('Row input cell:', 'A1:A2');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(INPUT_NOT_VALID);
    type('Row input cell:', '');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(INPUT_NOT_VALID);
  });
});
