import { describe, expect, it } from 'vitest';

import { getValue } from '../../shared/model/cells';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import {
  arrowsOf,
  auditingKeyDown,
  calculateNow,
  nextError,
  removeArrows,
  setCalculationMode,
  traceDependents,
  tracePrecedents,
} from './commands';

function book() {
  const store = createSheetsStore();
  const { id } = activeSheetOf(store.getState());
  store.getState().transact('Fill', (tx) => {
    tx.setCell(id, 0, 0, 1);
    tx.setCell(id, 1, 0, 2);
    tx.setCell(id, 2, 0, { formula: 'SUM(A1:A2)' });
    tx.setCell(id, 3, 0, { formula: 'A3*2' });
    tx.setCell(id, 5, 1, { formula: '1/0' });
  });
  return store;
}

describe('calculation', () => {
  it('holds formulas back in Manual until Calculate Now', () => {
    const store = book();
    const { id } = activeSheetOf(store.getState());
    setCalculationMode(store, 'manual');
    store.getState().transact('Edit', (tx) => tx.setCell(id, 0, 0, 10));
    expect(getValue(activeSheetOf(store.getState()), 2, 0)).toBe(3);
    calculateNow(store);
    expect(getValue(activeSheetOf(store.getState()), 2, 0)).toBe(12);
  });

  it('catches up on going back to Automatic', () => {
    const store = book();
    const { id } = activeSheetOf(store.getState());
    setCalculationMode(store, 'manual');
    store.getState().transact('Edit', (tx) => tx.setCell(id, 0, 0, 10));
    setCalculationMode(store, 'auto');
    expect(getValue(activeSheetOf(store.getState()), 3, 0)).toBe(24);
  });

  it('takes F9 from the grid', () => {
    const store = book();
    const { id } = activeSheetOf(store.getState());
    setCalculationMode(store, 'manual');
    store.getState().transact('Edit', (tx) => tx.setCell(id, 0, 0, 5));
    const handled = auditingKeyDown(store, {
      key: 'F9',
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
    });
    expect(handled).toBe(true);
    expect(getValue(activeSheetOf(store.getState()), 2, 0)).toBe(7);
  });
});

describe('error checking', () => {
  it('goes to the next error, and round to the first', () => {
    const store = book();
    nextError(store);
    expect(store.getState().selection.active).toEqual({ row: 5, col: 1 });
    store.getState().select(cellSelection(9, 9));
    nextError(store);
    expect(store.getState().selection.active).toEqual({ row: 5, col: 1 });
  });
});

describe('tracing', () => {
  it('goes a level further back each click, and clears', () => {
    const store = book();
    store.getState().select(cellSelection(3, 0));
    tracePrecedents(store);
    expect(arrowsOf(store)).toHaveLength(1);
    expect(arrowsOf(store)[0]?.from).toEqual({ top: 2, left: 0, bottom: 2, right: 0 });
    tracePrecedents(store);
    expect(arrowsOf(store)).toHaveLength(2);
    expect(arrowsOf(store)[1]?.from).toEqual({ top: 0, left: 0, bottom: 1, right: 0 });
    removeArrows(store);
    expect(arrowsOf(store)).toHaveLength(0);
  });

  it('points at the formulas that read a cell', () => {
    const store = book();
    store.getState().select(cellSelection(0, 0));
    traceDependents(store);
    expect(arrowsOf(store).map((arrow) => arrow.to)).toEqual([{ row: 2, col: 0 }]);
  });

  it('takes the arrows away when anything changes', () => {
    const store = book();
    const { id } = activeSheetOf(store.getState());
    store.getState().select(cellSelection(3, 0));
    tracePrecedents(store);
    store.getState().transact('Edit', (tx) => tx.setCell(id, 8, 8, 1));
    expect(arrowsOf(store)).toHaveLength(0);
  });
});
