import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { ALERT } from '../../shared/store/alert';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import {
  activePivotCell,
  clearActivePivot,
  openActiveFieldSettings,
  PIVOT_NAME_TAKEN,
  refreshActivePivot,
  setPivotOptions,
  togglePivotOption,
} from './analyze';
import { createPivot, PIVOT_FIELDS_PANE, selectedPivot } from './commands';
import { addField } from './definition';
import {
  draftPivot,
  insertRecommendedPivot,
  PIVOT_FIELD_SETTINGS,
  PIVOT_VALUE_SETTINGS,
} from './insert';

/** Region and Sales on Sheet1, and a table of Sum of Sales by Region at A3 of a new sheet. */
function setup() {
  const store = createSheetsStore(createWorkbook());
  const source = store.getState().activeSheet;
  const rows = [
    ['Region', 'Sales'],
    ['East', '10'],
    ['East', '20'],
    ['West', '30'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((line, r) => line.forEach((text, c) => tx.enter(source, r, c, text)));
  });
  store.getState().select(cellSelection(1, 0));
  const draft = draftPivot(store);
  if ('error' in draft) throw new Error(draft.error);
  const { cache, table } = draft.made;
  const built = addField(cache, addField(cache, table, 0, 'rows'), 1, 'data');
  expect(insertRecommendedPivot(store, draft.source, built)).toBeUndefined();
  const id = activeSheetOf(store.getState()).id;
  const value = (row: number, col: number) => store.getState().engine.getValue(id, row, col);
  return { store, source, id, value, pivotSource: draft.source };
}

describe('PivotTable Analyze', () => {
  it('opens Field Settings for the field or value under the active cell', () => {
    const { store } = setup();
    store.getState().select(cellSelection(3, 0));
    expect(activePivotCell(store)?.cell?.field).toBe(0);
    openActiveFieldSettings(store);
    expect(store.getState().dialog).toBe(PIVOT_FIELD_SETTINGS);
    expect(store.getState().dialogTarget).toBe('0');
    store.getState().set({ dialog: null });
    store.getState().select(cellSelection(3, 1));
    openActiveFieldSettings(store);
    expect(store.getState().dialog).toBe(PIVOT_VALUE_SETTINGS);
    expect(store.getState().dialogTarget).toBe('0');
  });

  it('renames a table unless another on the sheet has the name', () => {
    const { store, pivotSource } = setup();
    const hit = selectedPivot(store.getState());
    if (!hit) throw new Error('no table');
    const { name, options, rowGrandTotals, colGrandTotals } = hit.table;
    expect(
      setPivotOptions(store, hit, { name: ' Sales ', options, rowGrandTotals, colGrandTotals }),
    ).toBeUndefined();
    expect(selectedPivot(store.getState())?.table.name).toBe('Sales');
    expect(name).not.toBe('Sales');
    store.getState().undo();
    expect(selectedPivot(store.getState())?.table.name).toBe(name);
    expect(
      setPivotOptions(store, hit, { name: '', options, rowGrandTotals, colGrandTotals }),
    ).toBeTruthy();
    const sheet = activeSheetOf(store.getState()).name;
    expect(createPivot(store, pivotSource, { sheet, row: 2, col: 7 })).toBeUndefined();
    const other = activeSheetOf(store.getState()).pivotTables?.[1]?.name ?? '';
    expect(
      setPivotOptions(store, hit, {
        name: other.toLowerCase(),
        options,
        rowGrandTotals,
        colGrandTotals,
      }),
    ).toBe(PIVOT_NAME_TAKEN);
  });

  it('refreshes from the source, clears the fields and hides the headers', () => {
    const { store, source, value } = setup();
    expect(value(3, 1)).toBe(30);
    store.getState().transact('Typing', (tx) => tx.enter(source, 1, 1, '15'));
    expect(value(3, 1)).toBe(30);
    store.getState().select(cellSelection(3, 1));
    refreshActivePivot(store);
    expect(value(3, 1)).toBe(35);
    expect(value(2, 0)).toBe('Row Labels');
    togglePivotOption(store, 'showHeaders');
    expect(selectedPivot(store.getState())?.table.options.showHeaders).toBe(false);
    clearActivePivot(store);
    expect(selectedPivot(store.getState())?.table.rows).toEqual([]);
    expect(value(3, 1)).toBeNull();
  });

  it('says when the source has gone', () => {
    const { store, source } = setup();
    store.getState().transact('Clear', (tx) => {
      for (let r = 0; r < 4; r += 1) for (let c = 0; c < 2; c += 1) tx.enter(source, r, c, '');
    });
    refreshActivePivot(store);
    expect(store.getState().dialog).toBe(ALERT);
    expect(PIVOT_FIELDS_PANE).toBe('pivot-fields');
  });
});
