import { describe, expect, it } from 'vitest';

import { MAX_COLS } from '../../shared/model/address';
import { getValue } from '../../shared/model/cells';
import { DEFAULT_PERMISSIONS, type SheetPermissions } from '../../shared/model/protection';
import { ALERT } from '../../shared/store/alert';
import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from '../../shared/store/store';

import {
  cellsKeyDown,
  deleteCells,
  deleteLines,
  insertCells,
  insertLines,
  naturalWay,
  INSERT_CELLS,
} from './cells';

function grid(): SheetsStore {
  const store = createSheetsStore();
  const state = store.getState();
  const id = state.activeSheet;
  state.transact('x', (tx) => {
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) tx.setCell(id, row, col, row * 10 + col);
    tx.setCell(id, 4, 0, { formula: 'SUM(B1:B3)' });
  });
  return store;
}

const value = (store: SheetsStore, row: number, col: number) =>
  getValue(activeSheetOf(store.getState()), row, col);
const formula = (store: SheetsStore, row: number, col: number) =>
  store.getState().engine.getFormula(store.getState().activeSheet, row, col);

describe('inserting and deleting cells', () => {
  it('shifts cells right or down, formulas following, in one undoable step', () => {
    const store = grid();
    store.getState().select(cellSelection(1, 1));
    expect(insertCells(store, 'down')).toBe(true);
    expect(value(store, 1, 1)).toBeNull();
    expect(value(store, 2, 1)).toBe(11);
    expect(value(store, 1, 0)).toBe(10);
    expect(formula(store, 4, 0)).toBe('=SUM(B1:B4)');
    store.getState().undo();
    expect(value(store, 1, 1)).toBe(11);
    expect(insertCells(store, 'right')).toBe(true);
    expect(value(store, 1, 2)).toBe(11);
    expect(value(store, 1, 3)).toBe(12);
  });

  it('deletes cells, closing up left or up', () => {
    const store = grid();
    store.getState().select(cellSelection(0, 1));
    deleteCells(store, 'up');
    expect(value(store, 0, 1)).toBe(11);
    expect(formula(store, 4, 0)).toBe('=SUM(B1:B2)');
    store.getState().undo();
    deleteCells(store, 'left');
    expect(value(store, 0, 1)).toBe(2);
  });

  it('inserts and deletes whole rows and columns', () => {
    const store = grid();
    store.getState().select(rangeSelection({ top: 0, left: 1, bottom: 1, right: 1 }));
    insertLines(store, 'rows');
    expect(value(store, 2, 0)).toBe(0);
    expect(value(store, 0, 0)).toBeNull();
    deleteLines(store, 'rows');
    insertLines(store, 'cols');
    expect(value(store, 0, 2)).toBe(1);
    expect(value(store, 0, 0)).toBe(0);
    deleteLines(store, 'cols');
    expect(value(store, 0, 1)).toBe(1);
  });

  it('says why when ranges overlap', () => {
    const store = grid();
    const state = store.getState();
    state.select({
      ranges: [
        { top: 0, left: 0, bottom: 1, right: 0 },
        { top: 1, left: 2, bottom: 2, right: 2 },
      ],
      active: { row: 0, col: 0 },
      activeRange: 0,
      anchor: { row: 0, col: 0 },
    });
    expect(insertCells(store, 'down')).toBe(false);
    expect(store.getState().dialog).toBe(ALERT);
  });

  it('goes across for a tall selection, else down', () => {
    const store = grid();
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 3, right: 0 }));
    expect(naturalWay(store, true)).toBe('right');
    expect(naturalWay(store, false)).toBe('left');
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 0, right: 3 }));
    expect(naturalWay(store, true)).toBe('down');
  });

  it('asks with Ctrl++ on cells and inserts straight away on whole rows', () => {
    const store = grid();
    const key = { ctrlKey: true, metaKey: false, altKey: false, key: '+', code: 'Equal' };
    expect(cellsKeyDown(store, key)).toBe(true);
    expect(store.getState().dialog).toBe(INSERT_CELLS);
    store.getState().set({ dialog: null });
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 0, right: MAX_COLS - 1 }));
    cellsKeyDown(store, { ...key, key: '-', code: 'Minus' });
    expect(value(store, 0, 0)).toBe(10);
    expect(cellsKeyDown(store, { ...key, ctrlKey: false })).toBe(false);
  });
});

describe('on a protected sheet', () => {
  /** The grid, row 2 formatted (as Insert copies) and protected with `allow`. */
  function guarded(allow: Partial<SheetPermissions>) {
    const store = grid();
    const state = store.getState();
    state.transact('Bold', (tx) =>
      tx.patchStyle(state.activeSheet, [{ top: 1, left: 0, bottom: 1, right: 2 }], { bold: true }),
    );
    activeSheetOf(store.getState()).protection = { allow: { ...DEFAULT_PERMISSIONS, ...allow } };
    return store;
  }

  it('inserts whole rows only when Insert rows is allowed', () => {
    const refused = guarded({});
    refused.getState().select(cellSelection(2, 0));
    expect(insertLines(refused, 'rows')).toBe(false);
    expect(refused.getState().dialog).toBe(ALERT);
    expect(value(refused, 2, 0)).toBe(20);

    const allowed = guarded({ insertRows: true });
    allowed.getState().select(cellSelection(2, 0));
    expect(insertLines(allowed, 'rows')).toBe(true);
    expect(value(allowed, 3, 0)).toBe(20);
    expect(allowed.getState().dialog).toBeNull();
  });

  it('never shifts cells on their own', () => {
    const store = guarded({ insertRows: true, insertColumns: true });
    store.getState().select(cellSelection(1, 1));
    expect(insertCells(store, 'down')).toBe(false);
    expect(value(store, 1, 1)).toBe(11);
  });

  it('deletes rows only when allowed and none of their cells are locked', () => {
    const store = guarded({ deleteRows: true });
    store.getState().select(cellSelection(0, 0));
    expect(deleteLines(store, 'rows')).toBe(false);
    expect(value(store, 0, 0)).toBe(0);
    store.getState().set({ dialog: null });
    const state = store.getState();
    activeSheetOf(state).protection = undefined;
    state.transact('Unlock', (tx) =>
      tx.patchStyle(state.activeSheet, [{ top: 0, left: 0, bottom: 0, right: MAX_COLS - 1 }], {
        locked: false,
      }),
    );
    activeSheetOf(state).protection = { allow: { ...DEFAULT_PERMISSIONS, deleteRows: true } };
    expect(deleteLines(store, 'rows')).toBe(true);
    expect(value(store, 0, 0)).toBe(10);
  });
});
