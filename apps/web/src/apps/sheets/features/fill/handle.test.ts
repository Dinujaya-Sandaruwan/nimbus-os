import { describe, expect, it } from 'vitest';

import { getValue } from '../../shared/model/cells';
import { rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { doubleClickRow, dropHandle, fillDownBeside, handleDrag } from './handle';

const range = (top: number, left: number, bottom = top, right = left) => ({
  top,
  left,
  bottom,
  right,
});

describe('the fill handle', () => {
  it('extends whichever way the pointer is furthest out', () => {
    const source = range(2, 2, 3, 3);
    expect(handleDrag(source, { row: 6, col: 4 })).toEqual({
      kind: 'extend',
      way: 'down',
      count: 3,
      range: range(2, 2, 6, 3),
    });
    expect(handleDrag(source, { row: 1, col: 0 })).toMatchObject({ way: 'left', count: 2 });
    expect(handleDrag(source, { row: 3, col: 3 })).toBeNull();
    expect(handleDrag(source, { row: 2, col: 3 })).toEqual({
      kind: 'shrink',
      range: range(2, 2, 2, 3),
      cleared: range(3, 2, 3, 3),
    });
  });

  it('fills when let go past the range, and clears when let go inside it', () => {
    const store = createSheetsStore();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    state.transact('x', (tx) => {
      tx.setCell(sheet.id, 0, 0, 1);
      tx.setCell(sheet.id, 1, 0, 2);
    });
    state.select(rangeSelection(range(0, 0, 1, 0)));
    dropHandle(store, { row: 3, col: 0 });
    expect([2, 3].map((row) => getValue(sheet, row, 0))).toEqual([3, 4]);
    expect(store.getState().selection.ranges[0]).toEqual(range(0, 0, 3, 0));
    dropHandle(store, { row: 1, col: 0 });
    expect(getValue(sheet, 2, 0)).toBeNull();
    expect(store.getState().selection.ranges[0]).toEqual(range(0, 0, 1, 0));
  });

  it('counts a lone number up with Ctrl held', () => {
    const store = createSheetsStore();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    state.transact('x', (tx) => tx.setCell(sheet.id, 0, 0, 7));
    state.select(rangeSelection(range(0, 0)));
    dropHandle(store, { row: 0, col: 2 }, true);
    expect(getValue(sheet, 0, 2)).toBe(9);
  });

  it('fills down as far as the data beside on a double-click', () => {
    const store = createSheetsStore();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    state.transact('x', (tx) => {
      for (let row = 0; row < 5; row++) tx.setCell(sheet.id, row, 0, row);
      tx.setCell(sheet.id, 0, 1, 'Mon');
    });
    expect(doubleClickRow(sheet, range(0, 1))).toBe(4);
    expect(doubleClickRow(sheet, range(0, 3))).toBeUndefined();
    state.select(rangeSelection(range(0, 1)));
    fillDownBeside(store);
    expect(getValue(sheet, 4, 1)).toBe('Fri');
  });
});
