import { describe, expect, it } from 'vitest';

import { getCell, getValue } from '../../shared/model/cells';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle, patchStyle } from '../../shared/model/styles';
import { rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../../shared/store/store';

import { autoFill, fillKeyDown, fillSelection } from './fill';

/** A store with `rows` typed from A1, each row's entries across. */
function typed(rows: (string | number | null)[][]): SheetsStore {
  const store = createSheetsStore();
  const state = store.getState();
  state.transact('x', (tx) => {
    rows.forEach((line, row) =>
      line.forEach((entry, col) => {
        if (entry !== null) tx.enter(state.activeSheet, row, col, String(entry));
      }),
    );
  });
  return store;
}

const range = (top: number, left: number, bottom = top, right = left) => ({
  top,
  left,
  bottom,
  right,
});
const sheetOf = (store: SheetsStore) => activeSheetOf(store.getState());
const column = (store: SheetsStore, col: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => getValue(sheetOf(store), from + i, col));

describe('filling cells', () => {
  it('extends series down, with formulas shifted and formats copied', () => {
    const store = typed([
      [1, 'Mon', '=A1*2'],
      [2, 'Tue', null],
    ]);
    const state = store.getState();
    const sheet = sheetOf(store);
    const bold = patchStyle(state.engine.workbook.styles, 0, { bold: true });
    state.transact('x', (tx) => tx.setStyleId(sheet.id, 1, 0, bold));
    state.transact('Fill', (tx) => autoFill(tx, sheet, range(0, 0, 1, 2), 'down', 2));
    expect(column(store, 0, 2, 3)).toEqual([3, 4]);
    expect(column(store, 1, 2, 3)).toEqual(['Wed', 'Thu']);
    expect(getCell(sheet, 2, 2)?.formula).toBe('A3*2');
    expect(getCell(sheet, 3, 2)?.formula).toBeUndefined();
    expect(getStyle(state.engine.workbook.styles, styleIdAt(sheet, 3, 0)).bold).toBe(true);
    expect(getStyle(state.engine.workbook.styles, styleIdAt(sheet, 2, 0)).bold).toBeFalsy();
  });

  it('continues backwards filling up or left, stopping at the sheet edge', () => {
    const store = typed([[null, null, 5, 7]]);
    const sheet = sheetOf(store);
    store.getState().transact('Fill', (tx) => autoFill(tx, sheet, range(0, 2, 0, 3), 'left', 4));
    expect([getValue(sheet, 0, 0), getValue(sheet, 0, 1)]).toEqual([1, 3]);
  });

  it('passes rows a filter hid by', () => {
    const store = typed([[1], [2]]);
    const sheet = sheetOf(store);
    sheet.filteredRows = new Set([3]);
    store.getState().transact('Fill', (tx) => autoFill(tx, sheet, range(0, 0, 1, 0), 'down', 3));
    expect(column(store, 0, 2, 4)).toEqual([3, null, 4]);
  });

  it('copies the top row down with Ctrl+D and the cell above into one row', () => {
    const store = typed([[1, '=A1+1'], [2], [null]]);
    const state = store.getState();
    state.select(rangeSelection(range(0, 0, 2, 1)));
    expect(
      fillKeyDown(store, {
        ctrlKey: true,
        metaKey: false,
        altKey: false,
        shiftKey: false,
        code: 'KeyD',
      }),
    ).toBe(true);
    const sheet = sheetOf(store);
    expect(column(store, 0, 0, 2)).toEqual([1, 1, 1]);
    expect(getCell(sheet, 2, 1)?.formula).toBe('A3+1');

    state.select(rangeSelection(range(3, 0)));
    fillSelection(store, 'down');
    expect(getValue(sheet, 3, 0)).toBe(1);
  });

  it('fills right, up and left and undoes in one step', () => {
    const store = typed([
      [null, null, null],
      [null, 'x', null],
      [null, null, null],
    ]);
    const state = store.getState();
    const sheet = sheetOf(store);
    state.select(rangeSelection(range(1, 1, 1, 2)));
    fillSelection(store, 'right');
    expect(getValue(sheet, 1, 2)).toBe('x');
    state.select(rangeSelection(range(0, 1, 1, 1)));
    fillSelection(store, 'up');
    expect(getValue(sheet, 0, 1)).toBe('x');
    state.select(rangeSelection(range(1, 0, 1, 1)));
    fillSelection(store, 'left');
    expect(getValue(sheet, 1, 0)).toBe('x');
    store.getState().undo();
    expect(getValue(sheet, 1, 0)).toBeNull();
  });
});
