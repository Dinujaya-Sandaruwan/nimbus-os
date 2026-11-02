import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { GOAL_SEEK, INVALID_VALUE, SINGLE_CELL } from '../features/whatIf/commands';
import { INPUT_NOT_VALID } from '../features/whatIf/dataTable';
import { DATA_TABLE, useDataTables } from '../features/whatIf/dataTableCommands';
import { MUST_CONTAIN_FORMULA } from '../features/whatIf/goalSeek';
import { SCENARIO_MANAGER } from '../features/whatIf/scenarioCommands';
import { NAME_TAKEN } from '../features/whatIf/scenarios';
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

/** B1 =A1*2 over A1 holding 1, with A1 selected and Scenario Manager open. */
function scenarioSetup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    tx.enter(sheetId, 0, 0, '1');
    tx.enter(sheetId, 0, 1, '=A1*2');
  });
  store.getState().select(cellSelection(0, 0));
  render(
    <SheetsContext.Provider value={store}>
      <DialogHost />
    </SheetsContext.Provider>,
  );
  act(() => store.getState().openDialog(SCENARIO_MANAGER));
  const value = (row: number, col: number) => store.getState().engine.getValue(sheetId, row, col);
  const scenarios = () => activeSheetOf(store.getState()).scenarios?.scenarios ?? [];
  return { store, value, scenarios };
}

/** Add..., a name, OK, a value for A1, OK. */
function addScenario(name: string, a1: string) {
  click('Add...');
  type('Scenario name:', name);
  click('OK');
  type('1: $A$1', a1);
  click('OK');
}

describe('Data > What-If Analysis > Scenario Manager', () => {
  it('adds scenarios and shows them, each change a step Undo takes back', () => {
    const { store, value, scenarios } = scenarioSetup();
    expect(screen.getByText(/No Scenarios defined/)).toBeDefined();
    addScenario('Best', '5');
    addScenario('Worst', '-1');
    expect(scenarios().map((each) => each.name)).toEqual(['Best', 'Worst']);
    expect(scenarios()[0]).toMatchObject({ cells: [{ row: 0, col: 0, value: '5' }], locked: true });
    expect(screen.getByText('$A$1')).toBeDefined();
    fireEvent.click(screen.getByRole('option', { name: 'Best' }));
    click('Show');
    expect(value(0, 1)).toBe(10);
    expect(store.getState().undoLabel).toBe('Show Scenario');
    act(() => store.getState().undo());
    expect(value(0, 0)).toBe(1);
  });

  it('refuses a name taken and edits and deletes a scenario', () => {
    const { scenarios } = scenarioSetup();
    addScenario('Best', '5');
    click('Add...');
    type('Scenario name:', 'best');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(NAME_TAKEN);
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    click('Edit...');
    expect(screen.getByLabelText('Comment:')).toHaveProperty(
      'value',
      expect.stringMatching(/\nModified (by .+ )?on /),
    );
    click('OK');
    expect(screen.getByLabelText('1: $A$1')).toHaveProperty('value', '5');
    type('1: $A$1', '7');
    click('OK');
    expect(scenarios()[0]?.cells[0]?.value).toBe('7');
    click('Delete');
    expect(scenarios()).toEqual([]);
  });

  it('keeps hidden scenarios out of the list and locked ones fixed on a protected sheet', () => {
    const { store } = scenarioSetup();
    act(() => {
      const sheet = activeSheetOf(store.getState());
      sheet.scenarios = {
        scenarios: [
          { name: 'Shown', cells: [{ row: 0, col: 0, value: '2' }], locked: true, hidden: false },
          { name: 'Secret', cells: [{ row: 0, col: 0, value: '3' }], locked: false, hidden: true },
        ],
      };
      sheet.protection = { allow: { ...DEFAULT_PERMISSIONS } };
      store.getState().openDialog(SCENARIO_MANAGER);
    });
    expect(screen.queryByRole('option', { name: 'Secret' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('button', { name: 'Edit...' })).toHaveProperty('disabled', true);
  });
});
