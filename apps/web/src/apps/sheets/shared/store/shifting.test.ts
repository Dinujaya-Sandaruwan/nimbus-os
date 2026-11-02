import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS } from '../model/address';
import { getValue } from '../model/cells';
import { getStyle, patchStyle } from '../model/styles';
import { styleIdAt } from '../model/styleAt';

import {
  overlapAlong,
  PUSHED_OFF,
  shift,
  shiftEditOf,
  shiftProblem,
  SPLITS_MERGE,
  wayFor,
  type Shifter,
} from './shifting';
import { activeSheetOf, createSheetsStore } from './store';

const range = (top: number, left: number, bottom = top, right = left) => ({
  top,
  left,
  bottom,
  right,
});

describe('shifting cells', () => {
  it('makes the engine edit for each way', () => {
    const r = range(2, 1, 3, 4);
    expect(shiftEditOf(1, r, 'down', true)).toEqual({
      type: 'insert',
      sheetId: 1,
      axis: 'rows',
      at: 2,
      count: 2,
      span: { start: 1, end: 4 },
    });
    expect(shiftEditOf(1, r, 'left', false)).toMatchObject({
      type: 'delete',
      axis: 'cols',
      at: 1,
      count: 4,
      span: { start: 2, end: 3 },
    });
    expect(shiftEditOf(1, r, 'rows', true)).not.toHaveProperty('span');
  });

  it('treats whole rows and columns as such whatever the way', () => {
    expect(wayFor(range(0, 0, 1, MAX_COLS - 1), 'right')).toBe('rows');
    expect(wayFor(range(0, 2, MAX_ROWS - 1, 2), 'down')).toBe('cols');
    expect(wayFor(range(0, 0, 1, 1), 'right')).toBe('right');
  });

  it('refuses to push data off the sheet or cut a merged cell', () => {
    const store = createSheetsStore();
    const sheet = activeSheetOf(store.getState());
    store.getState().transact('x', (tx) => tx.setCell(sheet.id, MAX_ROWS - 1, 0, 1));
    expect(shiftProblem(sheet, shiftEditOf(sheet.id, range(0, 0), 'down', true))).toBe(PUSHED_OFF);
    expect(shiftProblem(sheet, shiftEditOf(sheet.id, range(0, 1), 'down', true))).toBeNull();
    sheet.merges = [range(5, 1, 5, 3)];
    expect(shiftProblem(sheet, shiftEditOf(sheet.id, range(4, 2), 'down', true))).toBe(
      SPLITS_MERGE,
    );
    expect(shiftProblem(sheet, shiftEditOf(sheet.id, range(4, 1, 4, 3), 'down', true))).toBeNull();
  });

  it('gives inserted rows the formatting of the row above', () => {
    const store = createSheetsStore();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    const bold = patchStyle(state.engine.workbook.styles, 0, { bold: true });
    state.transact('x', (tx) => {
      tx.setCell(sheet.id, 0, 0, 'a');
      tx.setStyleId(sheet.id, 0, 0, bold);
    });
    state.transact('Insert', (tx) => shift(tx, shiftEditOf(sheet.id, range(1, 0), 'rows', true)));
    expect(getStyle(state.engine.workbook.styles, styleIdAt(sheet, 1, 0)).bold).toBe(true);
    expect(getValue(sheet, 1, 0)).toBeNull();
  });

  it('finds ranges sharing rows or columns', () => {
    expect(overlapAlong([range(0, 0, 2, 0), range(1, 3, 4, 3)], 'down')).toBe(true);
    expect(overlapAlong([range(0, 0, 2, 0), range(1, 3, 4, 3)], 'right')).toBe(false);
  });
});

describe('shifters', () => {
  const edit = { type: 'insert', sheetId: 0, axis: 'rows', at: 1, count: 1 } as const;

  it('take part in refusing a shift', () => {
    const store = createSheetsStore();
    const sheet = activeSheetOf(store.getState());
    const refuses: Shifter = { problem: () => 'No.', prepare: () => ({}) };
    expect(shiftProblem(sheet, { ...edit, sheetId: sheet.id }, [refuses])).toBe('No.');
    expect(shiftProblem(sheet, { ...edit, sheetId: sheet.id })).toBeNull();
  });

  it('look before the cells move and change things after, undone with them', () => {
    const store = createSheetsStore();
    const id = store.getState().activeSheet;
    store.getState().transact('Typing', (tx) => tx.setCell(id, 1, 0, 'moves'));
    const seen: unknown[] = [];
    const writes: Shifter = {
      problem: () => null,
      prepare: (sheet) => {
        seen.push(getValue(sheet, 1, 0));
        return {
          engine: () => seen.push(getValue(activeSheetOf(store.getState()), 2, 0)),
          tx: (tx) => tx.setCell(id, 1, 0, 'written'),
        };
      },
    };
    store.getState().transact('Insert', (tx) => shift(tx, { ...edit, sheetId: id }, [writes]));
    const sheet = () => activeSheetOf(store.getState());
    expect(seen).toEqual(['moves', 'moves']);
    expect(getValue(sheet(), 1, 0)).toBe('written');
    expect(getValue(sheet(), 2, 0)).toBe('moves');
    store.getState().undo();
    expect(getValue(sheet(), 1, 0)).toBe('moves');
    expect(getValue(sheet(), 2, 0)).toBeNull();
  });
});
