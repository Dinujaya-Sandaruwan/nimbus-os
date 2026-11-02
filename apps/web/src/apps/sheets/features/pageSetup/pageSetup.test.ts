import { describe, expect, it } from 'vitest';

import { DEFAULT_PAGE_SETUP, pageSetupOf } from '../../shared/model/pageSetup';
import { changePageSetup } from '../../shared/store/pageSetup';
import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { createSheetsStore, activeSheetOf } from '../../shared/store/store';

import {
  clearPrintArea,
  hasBreakHere,
  insertBreakHere,
  parsePrintArea,
  parseTitles,
  removeBreakHere,
  setPrintArea,
} from './commands';
import { shiftBreaks, shiftSpan } from './pageSetupShifter';

describe('page setup commands', () => {
  it('changes the sheet as one undoable step', () => {
    const store = createSheetsStore();
    changePageSetup(store, 'Orientation', { orientation: 'landscape' });
    expect(pageSetupOf(activeSheetOf(store.getState())).orientation).toBe('landscape');
    store.getState().undo();
    expect(activeSheetOf(store.getState()).pageSetup).toBeUndefined();
    store.getState().redo();
    expect(pageSetupOf(activeSheetOf(store.getState())).orientation).toBe('landscape');
  });

  it("does nothing when nothing changes, so Undo isn't padded", () => {
    const store = createSheetsStore();
    changePageSetup(store, 'Orientation', { orientation: DEFAULT_PAGE_SETUP.orientation });
    expect(activeSheetOf(store.getState()).pageSetup).toBeUndefined();
  });

  it('sets and clears the print area from the selection', () => {
    const store = createSheetsStore();
    const range = { top: 1, left: 1, bottom: 4, right: 3 };
    store.getState().select(rangeSelection(range));
    setPrintArea(store);
    expect(pageSetupOf(activeSheetOf(store.getState())).printArea).toEqual(range);
    clearPrintArea(store);
    expect(pageSetupOf(activeSheetOf(store.getState())).printArea).toBeNull();
  });

  it('breaks above and to the left of the active cell', () => {
    const store = createSheetsStore();
    store.getState().select(cellSelection(5, 2));
    insertBreakHere(store);
    expect(activeSheetOf(store.getState()).pageBreaks).toEqual({ rows: [5], cols: [2] });
    expect(hasBreakHere(store)).toBe(true);
    removeBreakHere(store);
    expect(activeSheetOf(store.getState()).pageBreaks).toBeUndefined();
  });

  it('reads what is typed for the print area and titles', () => {
    expect(parsePrintArea('$A$1:$C$9')).toEqual({ top: 0, left: 0, bottom: 8, right: 2 });
    expect(parsePrintArea("='My Sheet'!B2:C3")).toEqual({ top: 1, left: 1, bottom: 2, right: 2 });
    expect(parsePrintArea('')).toBeNull();
    expect(parsePrintArea('nonsense')).toBeUndefined();
    expect(parseTitles('$1:$2', 'rows')).toEqual({ first: 0, last: 1 });
    expect(parseTitles('3', 'rows')).toEqual({ first: 2, last: 2 });
    expect(parseTitles('$B:$C', 'cols')).toEqual({ first: 1, last: 2 });
    expect(parseTitles('$A', 'cols')).toEqual({ first: 0, last: 0 });
    expect(parseTitles('$A:$A', 'rows')).toBeUndefined();
    expect(parseTitles('', 'cols')).toBeNull();
  });
});

describe('page setup when lines move', () => {
  const edit = (type: 'insert' | 'delete', at: number, count: number) => ({ type, at, count });

  it('grows a span with lines inserted inside it and moves it with lines before', () => {
    expect(shiftSpan({ first: 2, last: 5 }, edit('insert', 3, 2))).toEqual({ first: 2, last: 7 });
    expect(shiftSpan({ first: 2, last: 5 }, edit('insert', 0, 1))).toEqual({ first: 3, last: 6 });
    expect(shiftSpan({ first: 2, last: 5 }, edit('insert', 6, 1))).toEqual({ first: 2, last: 5 });
  });

  it('shrinks a span with lines deleted, and drops it when all go', () => {
    expect(shiftSpan({ first: 2, last: 5 }, edit('delete', 3, 2))).toEqual({ first: 2, last: 3 });
    expect(shiftSpan({ first: 2, last: 5 }, edit('delete', 0, 1))).toEqual({ first: 1, last: 4 });
    expect(shiftSpan({ first: 2, last: 5 }, edit('delete', 1, 3))).toEqual({ first: 1, last: 2 });
    expect(shiftSpan({ first: 2, last: 5 }, edit('delete', 4, 5))).toEqual({ first: 2, last: 3 });
    expect(shiftSpan({ first: 2, last: 5 }, edit('delete', 1, 9))).toBeNull();
  });

  it('moves breaks, and drops those on deleted lines', () => {
    expect(shiftBreaks([5, 9], edit('insert', 6, 2))).toEqual([5, 11]);
    expect(shiftBreaks([5, 9], edit('delete', 5, 2))).toEqual([7]);
  });
});
