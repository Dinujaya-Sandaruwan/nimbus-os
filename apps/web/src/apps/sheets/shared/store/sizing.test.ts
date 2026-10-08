import { describe, expect, it } from 'vitest';

import { MAX_COLS } from '../model/address';
import { DEFAULT_ROW_HEIGHT } from '../model/sheet';

import { rangeSelection } from './selection';
import {
  autoFit,
  fitHeight,
  hideLines,
  resizeLines,
  selectedSpans,
  unhideLines,
  wrappedLines,
} from './sizing';
import { activeSheetOf, createSheetsStore } from './store';

const setup = () => {
  const store = createSheetsStore();
  return { store, sheet: () => activeSheetOf(store.getState()) };
};

describe('column widths and row heights', () => {
  it('finds the runs a selection crosses, joining those that touch', () => {
    const selection = rangeSelection({ top: 0, left: 4, bottom: 3, right: 6 });
    selection.ranges.push(
      { top: 0, left: 1, bottom: 0, right: 3 },
      { top: 9, left: 9, bottom: 9, right: 9 },
    );
    expect(selectedSpans(selection, 'cols')).toEqual([
      [1, 6],
      [9, 9],
    ]);
    expect(selectedSpans(selection, 'rows')).toEqual([
      [0, 3],
      [9, 9],
    ]);
  });

  it('sizes columns in one step that undoes, and hides them at zero', () => {
    const { store, sheet } = setup();
    resizeLines(store, 'cols', [[1, 2]], 100);
    expect(sheet().colWidths.get(1)).toBe(100);
    expect(sheet().colWidths.get(2)).toBe(100);
    store.getState().undo();
    expect(sheet().colWidths.size).toBe(0);
    resizeLines(store, 'cols', [[3, 3]], 0);
    expect(sheet().hiddenCols.has(3)).toBe(true);
    expect(store.getState().undoLabel).toBe('Column Width');
  });

  it('shows hidden lines again when given a size, and sets the default for the whole sheet', () => {
    const { store, sheet } = setup();
    hideLines(store, 'rows', [[2, 4]]);
    resizeLines(store, 'rows', [[3, 3]], 30);
    expect([...sheet().hiddenRows]).toEqual([2, 4]);
    resizeLines(store, 'cols', [[0, MAX_COLS - 1]], 90);
    expect(sheet().defaultColWidth).toBe(90);
  });

  it('unhides only the hidden lines inside the runs', () => {
    const { store, sheet } = setup();
    hideLines(store, 'cols', [
      [1, 1],
      [5, 5],
    ]);
    expect(unhideLines(store, 'cols', [[0, 2]])).toBe(true);
    expect([...sheet().hiddenCols]).toEqual([5]);
    expect(unhideLines(store, 'cols', [[0, 2]])).toBe(false);
  });

  it('wraps text between words', () => {
    // Without a canvas, a character is half the font size wide: 5px at 10px.
    expect(wrappedLines('aaaa bbbb cccc', '400 10px Calibri', 50)).toBe(2);
    expect(wrappedLines('one\ntwo', '400 10px Calibri', 500)).toBe(2);
  });

  it('AutoFits a column to its widest entry and a row to its tallest', () => {
    const { store, sheet } = setup();
    const state = store.getState();
    state.transact('Typing', (tx) => {
      tx.enter(state.activeSheet, 0, 0, 'a fairly long heading');
      tx.enter(state.activeSheet, 1, 0, '7');
      tx.patchStyle(state.activeSheet, [{ top: 1, left: 0, bottom: 1, right: 0 }], {
        fontSize: 24,
      });
    });
    autoFit(store, 'cols', [[0, 1]]);
    expect(sheet().colWidths.get(0)).toBeGreaterThan(100);
    // An empty column keeps its width.
    expect(sheet().colWidths.has(1)).toBe(false);
    const { workbook } = store.getState().engine;
    expect(fitHeight(sheet(), workbook.styles, 1900, 1)).toBeGreaterThan(DEFAULT_ROW_HEIGHT);
    expect(fitHeight(sheet(), workbook.styles, 1900, 0)).toBeNull();
    autoFit(store, 'rows', [[0, 1]]);
    expect(sheet().rowHeights.get(1)).toBeGreaterThan(40);
    expect(store.getState().undoLabel).toBe('AutoFit Row Height');
  });

  it('counts SUBTOTAL again when rows are hidden, shown and the hiding undone', () => {
    const { store } = setup();
    const state = store.getState();
    const id = state.activeSheet;
    state.transact('Typing', (tx) => {
      for (const [row, text] of ['1', '2', '3'].entries()) tx.enter(id, row, 0, text);
      tx.enter(id, 3, 0, '=SUBTOTAL(109,A1:A3)');
    });
    const total = () => store.getState().engine.getValue(id, 3, 0);
    expect(total()).toBe(6);
    hideLines(store, 'rows', [[1, 1]]);
    expect(total()).toBe(4);
    store.getState().undo();
    expect(total()).toBe(6);
    store.getState().redo();
    unhideLines(store, 'rows', [[1, 1]]);
    expect(total()).toBe(6);
  });
});
