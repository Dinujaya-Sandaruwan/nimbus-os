import { describe, expect, it } from 'vitest';

import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import { createWorkbook } from '../../shared/model/workbook';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import {
  clearPivot,
  createPivot,
  deletePivot,
  movePivot,
  PIVOT_OVERLAP,
  proposedSource,
  refreshAll,
  selectedPivot,
  updatePivot,
} from './commands';
import { toggleField } from './definition';
import { pivotAt } from './query';

const SOURCE = [
  ['Region', 'Product', 'Sales'],
  ['East', 'A', '10'],
  ['East', 'B', '20'],
  ['West', 'A', '30'],
];

function setup() {
  const store = createSheetsStore(createWorkbook());
  const data = store.getState().activeSheet;
  store.getState().transact('Typing', (tx) => {
    SOURCE.forEach((line, r) => {
      line.forEach((text, c) => {
        tx.enter(data, r, c, text);
      });
    });
  });
  const value = (sheetId: number, row: number, col: number) =>
    store.getState().engine.getValue(sheetId, row, col);
  const source = {
    type: 'range' as const,
    sheet: 'Sheet1',
    range: { top: 0, left: 0, bottom: 3, right: 2 },
  };
  return { store, data, value, source };
}

/** Regions on rows, Sum of Sales as the values. */
function byRegion(store: ReturnType<typeof setup>['store'], sheetId: number) {
  const hit = pivotAt(store.getState().engine.workbook, sheetId, 2, 0);
  if (!hit) throw new Error('no PivotTable');
  const table = toggleField(hit.cache, toggleField(hit.cache, hit.table, 0, true), 2, true);
  expect(updatePivot(store, sheetId, hit.index, table)).toBeUndefined();
}

describe('PivotTable commands', () => {
  it('makes a table on a new sheet before the active one, showing the Fields pane', () => {
    const { store, data, source } = setup();
    expect(createPivot(store, source, undefined)).toBeUndefined();
    const state = store.getState();
    expect(state.activeSheet).not.toBe(data);
    expect(state.engine.workbook.sheets.map((s) => s.id).indexOf(state.activeSheet)).toBe(0);
    expect(state.selection.active).toEqual({ row: 2, col: 0 });
    expect(state.pane).toBe('pivot-fields');
    expect(state.engine.workbook.pivotCaches).toHaveLength(1);
    expect(activeSheetOf(state).pivotTables?.[0]?.name).toBe('PivotTable1');
    expect(selectedPivot(state)?.table.name).toBe('PivotTable1');
  });

  it('writes the cells, rewrites them on change and takes it all back with undo', () => {
    const { store, data, value, source } = setup();
    createPivot(store, source, { sheet: 'Sheet1', row: 0, col: 5 });
    const hit = pivotAt(store.getState().engine.workbook, data, 0, 5);
    expect(hit).toBeDefined();
    if (!hit) return;
    const table = toggleField(hit.cache, toggleField(hit.cache, hit.table, 0, true), 2, true);
    updatePivot(store, data, hit.index, table);
    expect(value(data, 0, 5)).toBe('Row Labels');
    expect(value(data, 0, 6)).toBe('Sum of Sales');
    expect(value(data, 1, 5)).toBe('East');
    expect(value(data, 1, 6)).toBe(30);
    expect(value(data, 3, 5)).toBe('Grand Total');
    expect(value(data, 3, 6)).toBe(60);

    // Taking Region off leaves a single total: the old rows are emptied.
    updatePivot(store, data, hit.index, toggleField(hit.cache, table, 0, false));
    expect(value(data, 1, 5)).toBe(60);
    expect(value(data, 3, 5)).toBeNull();

    store.getState().undo();
    expect(value(data, 3, 6)).toBe(60);
    store.getState().undo();
    expect(value(data, 0, 5)).toBeNull();
    store.getState().undo();
    expect(store.getState().engine.workbook.pivotCaches ?? []).toHaveLength(0);
    expect(activeSheetOf(store.getState()).pivotTables ?? []).toHaveLength(0);
    store.getState().redo();
    expect(activeSheetOf(store.getState()).pivotTables).toHaveLength(1);
  });

  it('gives value cells the number format of their field', () => {
    const { store, source } = setup();
    createPivot(store, source, undefined);
    const sheetId = store.getState().activeSheet;
    byRegion(store, sheetId);
    const hit = pivotAt(store.getState().engine.workbook, sheetId, 2, 0);
    if (!hit) throw new Error('no PivotTable');
    updatePivot(store, sheetId, hit.index, {
      ...hit.table,
      data: hit.table.data.map((d) => ({ ...d, numFmt: '0.00' })),
    });
    const state = store.getState();
    const fmt = getStyle(
      state.engine.workbook.styles,
      styleIdAt(activeSheetOf(state), 3, 1),
    ).numFmt;
    expect(fmt).toBe('0.00');
  });

  it('refuses to put a table over another', () => {
    const { store, data, source } = setup();
    createPivot(store, source, { sheet: 'Sheet1', row: 0, col: 5 });
    expect(createPivot(store, source, { sheet: 'Sheet1', row: 4, col: 6 })).toBe(PIVOT_OVERLAP);
    expect(createPivot(store, source, { sheet: 'Sheet1', row: 0, col: 9 })).toBeUndefined();
    expect(
      store.getState().engine.workbook.sheets.find((s) => s.id === data)?.pivotTables,
    ).toHaveLength(2);
  });

  it('answers Excel’s message for a source that isn’t valid', () => {
    const { store } = setup();
    const bad = {
      type: 'range' as const,
      sheet: 'Sheet1',
      range: { top: 0, left: 0, bottom: 3, right: 3 },
    };
    expect(createPivot(store, bad, undefined)).toMatch(/PivotTable/);
  });

  it('refreshes tables from changed source data', () => {
    const { store, data, value, source } = setup();
    createPivot(store, source, undefined);
    const sheetId = store.getState().activeSheet;
    byRegion(store, sheetId);
    expect(value(sheetId, 3, 1)).toBe(30);
    store.getState().transact('Typing', (tx) => tx.enter(data, 1, 2, '100'));
    expect(value(sheetId, 3, 1)).toBe(30);
    expect(refreshAll(store)).toBeUndefined();
    expect(value(sheetId, 3, 1)).toBe(120);
  });

  it('clears, moves and deletes a table', () => {
    const { store, source, value } = setup();
    createPivot(store, source, undefined);
    const sheetId = store.getState().activeSheet;
    byRegion(store, sheetId);
    const book = () => store.getState().engine.workbook;
    let hit = pivotAt(book(), sheetId, 2, 0);
    if (!hit) throw new Error('no PivotTable');
    expect(
      movePivot(store, hit, { sheet: activeSheetOf(store.getState()).name, row: 10, col: 3 }),
    ).toBeUndefined();
    expect(value(sheetId, 2, 0)).toBeNull();
    expect(value(sheetId, 10, 3)).toBe('Row Labels');
    hit = pivotAt(book(), sheetId, 10, 3);
    if (!hit) throw new Error('no PivotTable');
    clearPivot(store, hit);
    expect(value(sheetId, 10, 3)).toBeNull();
    expect(pivotAt(book(), sheetId, 10, 3)?.table.data).toHaveLength(0);
    hit = pivotAt(book(), sheetId, 10, 3);
    if (!hit) throw new Error('no PivotTable');
    deletePivot(store, hit);
    expect(pivotAt(book(), sheetId, 10, 3)).toBeUndefined();
    expect(book().pivotCaches).toHaveLength(0);
  });

  it('proposes the current region or the table at the active cell as the source', () => {
    const { store } = setup();
    store.getState().select(cellSelection(1, 1));
    expect(proposedSource(store.getState())).toBe('Sheet1!$A$1:$C$4');
  });

  it('fits a table’s columns to its cells on update, leaving a long title above alone', () => {
    const { store, source } = setup();
    expect(createPivot(store, source, undefined)).toBeUndefined();
    const sheetId = store.getState().activeSheet;
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, 'A title far longer than anything in the table below it');
    });
    const sheet = () => activeSheetOf(store.getState());
    byRegion(store, sheetId);
    const fitted = sheet().colWidths.get(0) ?? 0;
    expect(fitted).toBeGreaterThan(70);
    expect(fitted).toBeLessThan(140);
    store.getState().undo();
    expect(sheet().colWidths.get(0)).not.toBe(fitted);
  });

  it('keeps column widths when a table has autofit turned off', () => {
    const { store, source } = setup();
    expect(
      createPivot(store, source, undefined, (_cache, table) => ({
        ...table,
        options: { ...table.options, autoFit: false },
      })),
    ).toBeUndefined();
    const sheetId = store.getState().activeSheet;
    byRegion(store, sheetId);
    expect(activeSheetOf(store.getState()).colWidths.size).toBe(0);
  });
});
