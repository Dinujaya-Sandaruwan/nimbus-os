import { describe, expect, it } from 'vitest';

import { createSheetsStore } from '../../shared/store/store';
import { activeSheetOf } from '../../shared/store/store';

import { aggregate, figureValue } from './aggregate';

function sheetWith(entries: [number, number, string][]) {
  const store = createSheetsStore();
  const state = store.getState();
  state.transact('Typing', (tx) => {
    for (const [row, col, text] of entries) tx.enter(state.activeSheet, row, col, text);
  });
  return activeSheetOf(store.getState());
}

describe('status bar figures', () => {
  const sheet = sheetWith([
    [0, 0, '4'],
    [1, 0, '10'],
    [2, 0, 'text'],
    [3, 0, '=A1*2'],
    [4, 0, 'TRUE'],
  ]);
  const column = { top: 0, left: 0, bottom: 1048575, right: 0 };

  it('counts what cells hold and adds up the numbers, formulas by their values', () => {
    const figures = aggregate(sheet, [column]);
    expect(figures).toMatchObject({ count: 5, numbers: 3, sum: 22, min: 4, max: 10 });
    expect(figureValue(figures, 'average')).toBeCloseTo(22 / 3);
  });

  it('counts a cell in two ranges once', () => {
    const range = { top: 0, left: 0, bottom: 1, right: 0 };
    expect(aggregate(sheet, [range, range]).sum).toBe(14);
  });

  it('shows nothing for one cell, and only counts for text', () => {
    const one = aggregate(sheet, [{ top: 0, left: 0, bottom: 0, right: 0 }]);
    expect(figureValue(one, 'sum')).toBeUndefined();
    const text = aggregate(sheet, [{ top: 2, left: 0, bottom: 2, right: 0 }, column]);
    expect(figureValue(text, 'count')).toBe(5);
    const words = aggregate(
      sheetWith([
        [0, 0, 'a'],
        [1, 0, 'b'],
      ]),
      [column],
    );
    expect(figureValue(words, 'count')).toBe(2);
    expect(figureValue(words, 'sum')).toBeUndefined();
  });
});
