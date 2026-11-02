import { describe, expect, it } from 'vitest';

import { MAX_ROWS } from '../model/address';
import { getCell } from '../model/cells';
import { styleIdAt } from '../model/styleAt';
import { getStyle } from '../model/styles';
import { createWorkbook } from '../model/workbook';

import { HISTORY_LIMIT } from './history';
import { cellSelection } from './selection';
import { activeSheetOf, createSheetsStore, isDirty } from './store';

function setup() {
  const store = createSheetsStore(createWorkbook());
  const sheetId = store.getState().activeSheet;
  const value = (row: number, col: number) =>
    store.getState().engine.getValue(store.getState().activeSheet, row, col);
  const style = (row: number, col: number) => {
    const state = store.getState();
    return getStyle(state.engine.workbook.styles, styleIdAt(activeSheetOf(state), row, col));
  };
  return { store, sheetId, value, style };
}

describe('undo and redo', () => {
  it('takes back typing and puts it back, recalculating', () => {
    const { store, sheetId, value } = setup();
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, '2');
      tx.enter(sheetId, 0, 1, '=A1*2');
    });
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, '5'));
    expect(value(0, 1)).toBe(10);
    store.getState().undo();
    expect(value(0, 0)).toBe(2);
    expect(value(0, 1)).toBe(4);
    store.getState().undo();
    expect(value(0, 0)).toBeNull();
    expect(store.getState().engine.getFormula(sheetId, 0, 1)).toBeUndefined();
    store.getState().redo();
    store.getState().redo();
    expect(value(0, 1)).toBe(10);
  });

  it('names what Undo and Redo would do', () => {
    const { store, sheetId } = setup();
    expect(store.getState().undoLabel).toBeNull();
    store.getState().transact('Typing "a" in A1', (tx) => tx.enter(sheetId, 0, 0, 'a'));
    expect(store.getState().undoLabel).toBe('Typing "a" in A1');
    store.getState().undo();
    expect(store.getState().undoLabel).toBeNull();
    expect(store.getState().redoLabel).toBe('Typing "a" in A1');
    store.getState().transact('Clear', (tx) => tx.clearContents(sheetId, [cellRangeA1()]));
    // A new change clears what was undone, as in Excel.
    expect(store.getState().redoLabel).toBeNull();
  });

  it('restores cleared cells, formulas and all', () => {
    const { store, sheetId, value } = setup();
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, '3');
      tx.enter(sheetId, 1, 0, '=A1+1');
    });
    store
      .getState()
      .transact('Clear', (tx) =>
        tx.clearContents(sheetId, [{ top: 0, bottom: 1, left: 0, right: 0 }]),
      );
    expect(value(1, 0)).toBeNull();
    store.getState().undo();
    expect(value(1, 0)).toBe(4);
  });

  it('takes back formatting, of cells and whole columns', () => {
    const { store, sheetId, style } = setup();
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 2, 2, 'x'));
    store.getState().transact('Bold', (tx) =>
      tx.patchStyle(sheetId, [{ top: 0, bottom: MAX_ROWS - 1, left: 2, right: 2 }], {
        bold: true,
      }),
    );
    expect(style(2, 2).bold).toBe(true);
    expect(style(50, 2).bold).toBe(true);
    store.getState().undo();
    expect(style(2, 2).bold).toBe(false);
    expect(style(50, 2).bold).toBe(false);
    expect(activeSheetOf(store.getState()).colStyles.size).toBe(0);
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, '50%'));
    expect(style(0, 0).numFmt).toBe('0%');
    store.getState().undo();
    expect(getCell(activeSheetOf(store.getState()), 0, 0)).toBeUndefined();
  });

  it('takes back sizes, hiding, merges and sheet settings', () => {
    const { store, sheetId } = setup();
    const sheet = () => activeSheetOf(store.getState());
    store.getState().transact('Format', (tx) => {
      tx.setColWidth(sheetId, 1, 120);
      tx.setRowHeight(sheetId, 3, 40);
      tx.setHidden(sheetId, 'cols', [4, 5], true);
      tx.setMerges(sheetId, [{ top: 0, bottom: 1, left: 0, right: 1 }]);
      tx.updateSheet(sheetId, { tabColor: '#FF0000', freeze: { rows: 1, cols: 0 } });
    });
    store.getState().undo();
    expect(sheet().colWidths.size).toBe(0);
    expect(sheet().rowHeights.size).toBe(0);
    expect(sheet().hiddenCols.size).toBe(0);
    expect(sheet().merges).toEqual([]);
    expect(sheet().tabColor).toBeNull();
    expect(sheet().freeze).toBeNull();
    store.getState().redo();
    expect(sheet().colWidths.get(1)).toBe(120);
    expect(sheet().hiddenCols.has(5)).toBe(true);
    expect(sheet().freeze).toEqual({ rows: 1, cols: 0 });
  });

  it('takes back inserted rows by putting back the workbook from before', () => {
    const { store, sheetId, value } = setup();
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, '1');
      tx.enter(sheetId, 1, 0, '=A1*10');
    });
    store
      .getState()
      .transact('Insert Rows', (tx) => tx.structure((engine) => engine.insertRows(sheetId, 0, 2)));
    expect(value(3, 0)).toBe(10);
    expect(store.getState().engine.getFormula(sheetId, 3, 0)).toBe('=A3*10');
    const engine = store.getState().engine;
    store.getState().undo();
    expect(store.getState().engine).not.toBe(engine);
    expect(value(1, 0)).toBe(10);
    expect(value(3, 0)).toBeNull();
    // Later edits find the new engine.
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, '2'));
    expect(value(1, 0)).toBe(20);
    store.getState().undo();
    store.getState().redo();
    expect(value(1, 0)).toBe(20);
  });

  it('shows the sheet a deleted one leaves behind, and brings it back', () => {
    const { store, sheetId } = setup();
    const added = store
      .getState()
      .transact('Insert Sheet', (tx) => tx.structure((engine) => engine.addSheet()))!.sheetId;
    store.getState().setActiveSheet(added);
    store.getState().undo();
    expect(store.getState().activeSheet).toBe(sheetId);
    expect(store.getState().engine.workbook.sheets).toHaveLength(1);
    store.getState().redo();
    expect(store.getState().engine.workbook.sheets).toHaveLength(2);
  });

  it('selects what an undone change was made on', () => {
    const { store, sheetId } = setup();
    store.getState().select(cellSelection(4, 4), { reveal: false });
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 4, 4, 'x'));
    store.getState().select(cellSelection(9, 9), { reveal: false });
    store.getState().undo();
    expect(store.getState().selection.active).toEqual({ row: 4, col: 4 });
  });

  it('reads as saved again after undoing back to the save', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, 'a'));
    store.getState().markSaved('/home/a.xlsx', 'a.xlsx');
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, 'b'));
    expect(isDirty(store.getState())).toBe(true);
    store.getState().undo();
    expect(isDirty(store.getState())).toBe(false);
    store.getState().undo();
    expect(isDirty(store.getState())).toBe(true);
  });

  it('rolls a transaction back when it fails', () => {
    const { store, sheetId, value } = setup();
    expect(() =>
      store.getState().transact('Broken', (tx) => {
        tx.enter(sheetId, 0, 0, '7');
        throw new Error('no');
      }),
    ).toThrow('no');
    expect(value(0, 0)).toBeNull();
    expect(store.getState().undoLabel).toBeNull();
  });

  it('joins nested transactions into one step and skips ones that change nothing', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Outer', (tx) => {
      tx.enter(sheetId, 0, 0, 'a');
      store.getState().transact('Inner', (inner) => inner.enter(sheetId, 1, 0, 'b'));
    });
    store.getState().transact('Nothing', () => undefined);
    expect(store.getState().undoLabel).toBe('Outer');
    store.getState().undo();
    expect(store.getState().engine.getValue(sheetId, 1, 0)).toBeNull();
  });

  it('runs steps recorded by hand', () => {
    const { store } = setup();
    const log: string[] = [];
    store
      .getState()
      .transact('Custom', (tx) =>
        tx.record({ undo: () => log.push('undo'), redo: () => log.push('redo') }),
      );
    store.getState().undo();
    store.getState().redo();
    expect(log).toEqual(['undo', 'redo']);
  });

  it(`keeps the last ${String(HISTORY_LIMIT)} changes`, () => {
    const { store, sheetId } = setup();
    for (let i = 0; i <= HISTORY_LIMIT; i++)
      store.getState().transact(`Typing ${String(i)}`, (tx) => tx.enter(sheetId, i, 0, 'x'));
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) store.getState().undo();
    expect(store.getState().engine.getValue(sheetId, 0, 0)).toBe('x');
    expect(store.getState().engine.getValue(sheetId, 1, 0)).toBeNull();
  });
});

function cellRangeA1() {
  return { top: 0, bottom: 0, left: 0, right: 0 };
}
