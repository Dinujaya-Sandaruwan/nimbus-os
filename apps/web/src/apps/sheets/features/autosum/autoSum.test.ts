import { describe, expect, it } from 'vitest';

import { getCell } from '../../shared/model/cells';
import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../../shared/store/store';

import { autoSum, autoSumKeyDown } from './autoSum';
import { guessRange, totalsFor } from './guess';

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

const sheetOf = (store: SheetsStore) => activeSheetOf(store.getState());
const formulaAt = (store: SheetsStore, row: number, col: number) =>
  getCell(sheetOf(store), row, col)?.formula;

describe("AutoSum's guess", () => {
  it('takes the numbers above, up to a heading', () => {
    const store = typed([['Sales'], [1], [2], [3]]);
    expect(guessRange(sheetOf(store), 4, 0)).toEqual({ top: 1, left: 0, bottom: 3, right: 0 });
  });

  it('takes in blanks between the numbers and the cell', () => {
    const store = typed([[1], [2], [null]]);
    expect(guessRange(sheetOf(store), 3, 0)).toEqual({ top: 0, left: 0, bottom: 2, right: 0 });
  });

  it('goes left when nothing is above, and stops at a total', () => {
    const store = typed([['x', 1, 2]]);
    expect(guessRange(sheetOf(store), 0, 3)).toEqual({ top: 0, left: 1, bottom: 0, right: 2 });
    const totals = typed([[1], [2], ['=SUM(A1:A2)'], [4], [5]]);
    expect(guessRange(sheetOf(totals), 5, 0)).toEqual({ top: 3, left: 0, bottom: 4, right: 0 });
    expect(guessRange(sheetOf(typed([['a']])), 1, 0)).toBeUndefined();
  });

  it('puts totals under columns and, with an empty last column, beside rows', () => {
    const store = typed([
      [1, 2, null],
      [3, 4, null],
      [null, null, null],
    ]);
    const totals = totalsFor(sheetOf(store), { top: 0, left: 0, bottom: 2, right: 2 });
    expect(totals.map(({ row, col }) => [row, col])).toEqual([
      [2, 0],
      [2, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
    const full = totalsFor(sheetOf(store), { top: 0, left: 0, bottom: 1, right: 1 });
    expect(full.map(({ row, col }) => [row, col])).toEqual([
      [2, 0],
      [2, 1],
    ]);
  });
});

describe('AutoSum', () => {
  it('starts a formula pointing at the guess for one cell', () => {
    const store = typed([[1], [2]]);
    store.getState().select(cellSelection(2, 0));
    autoSum(store);
    const edit = store.getState().edit;
    expect(edit?.text).toBe('=SUM(A1:A2)');
    expect(edit?.mode).toBe('point');
    expect(edit?.pointing?.range).toEqual({ top: 0, left: 0, bottom: 1, right: 0 });
  });

  it('starts an empty function when it finds nothing', () => {
    const store = typed([]);
    autoSum(store, 'MAX');
    expect(store.getState().edit).toMatchObject({ text: '=MAX()', selStart: 5 });
  });

  it('writes totals for a range straight away, selecting them too', () => {
    const store = typed([
      [1, 2],
      [3, 4],
    ]);
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 1, right: 1 }));
    autoSum(store, 'AVERAGE');
    expect(formulaAt(store, 2, 0)).toBe('AVERAGE(A1:A2)');
    expect(formulaAt(store, 2, 1)).toBe('AVERAGE(B1:B2)');
    expect(store.getState().selection.ranges[0]).toEqual({ top: 0, left: 0, bottom: 2, right: 1 });
    store.getState().undo();
    expect(formulaAt(store, 2, 0)).toBeUndefined();
  });

  it('uses SUBTOTAL over rows a filter hid', () => {
    const store = typed([[1], [2]]);
    sheetOf(store).filteredRows = new Set([1]);
    store.getState().select(cellSelection(2, 0));
    autoSum(store);
    expect(store.getState().edit?.text).toBe('=SUBTOTAL(9,A1:A2)');
  });

  it('answers Alt+=', () => {
    const store = typed([[1]]);
    store.getState().select(cellSelection(1, 0));
    const key = { altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, code: 'Equal' };
    expect(autoSumKeyDown(store, key)).toBe(true);
    expect(store.getState().edit?.text).toBe('=SUM(A1)');
  });
});
