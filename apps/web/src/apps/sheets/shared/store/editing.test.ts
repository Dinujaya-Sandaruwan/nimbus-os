import { describe, expect, it } from 'vitest';

import { getCell } from '../model/cells';
import { styleIdAt } from '../model/styleAt';
import { getStyle } from '../model/styles';

import { cancelEdit, checkEdit, commitEdit, editText, startEdit, updateEdit } from './editing';
import { rangeSelection } from './selection';
import { activeSheetOf, createSheetsStore, type SheetsStore } from './store';

function typed(store: SheetsStore, row: number, col: number, text: string) {
  const state = store.getState();
  state.transact('Typing', (tx) => tx.enter(state.activeSheet, row, col, text));
}

const textAt = (store: SheetsStore, row: number, col: number) => {
  const state = store.getState();
  return editText(activeSheetOf(state), state.engine.workbook.styles, row, col);
};

describe('editText', () => {
  it('shows formulas, dates, percentages and numbers as Excel edits them', () => {
    const store = createSheetsStore();
    typed(store, 0, 0, '=SUM(1,2)');
    typed(store, 1, 0, '3/14/2024');
    typed(store, 2, 0, '12.5%');
    typed(store, 3, 0, '0.1');
    typed(store, 4, 0, 'plain');
    expect(textAt(store, 0, 0)).toBe('=SUM(1,2)');
    expect(textAt(store, 1, 0)).toBe('3/14/2024');
    expect(textAt(store, 2, 0)).toBe('12.5%');
    expect(textAt(store, 3, 0)).toBe('0.1');
    expect(textAt(store, 4, 0)).toBe('plain');
    expect(textAt(store, 9, 9)).toBe('');
  });
});

describe('checkEdit', () => {
  it('closes parentheses left open and points at what it cannot read', () => {
    expect(checkEdit('=SUM(1,2')).toEqual({ ok: true, formula: '=SUM(1,2)' });
    expect(checkEdit('hello')).toEqual({ ok: true });
    const bad = checkEdit('=1+*2');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.start).toBeGreaterThanOrEqual(1);
  });
});

describe('an edit', () => {
  it('starts with the cell text, commits it as one undo step, and cancels cleanly', () => {
    const store = createSheetsStore();
    typed(store, 0, 0, '5');
    startEdit(store, { mode: 'edit' });
    expect(store.getState().edit).toMatchObject({ text: '5', mode: 'edit', selStart: 1 });
    updateEdit(store, { text: '7', selStart: 1, selEnd: 1 });
    expect(commitEdit(store)).toEqual({ ok: true });
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.value).toBe(7);
    expect(store.getState().edit).toBeNull();
    expect(store.getState().undoLabel).toBe("Typing '7' in A1");
    store.getState().undo();
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.value).toBe(5);

    startEdit(store, { text: 'x' });
    cancelEdit(store);
    expect(store.getState().edit).toBeNull();
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.value).toBe(5);
  });

  it('keeps a formula it cannot read in the editor', () => {
    const store = createSheetsStore();
    startEdit(store, { text: '=1+*2' });
    const result = commitEdit(store);
    expect(result.ok).toBe(false);
    expect(store.getState().edit?.text).toBe('=1+*2');
  });

  it('fills every selected cell with Ctrl+Enter, adjusting formulas', () => {
    const store = createSheetsStore();
    store.getState().select(rangeSelection({ top: 0, left: 1, bottom: 2, right: 1 }));
    startEdit(store, { text: '=A1*2' });
    commitEdit(store, { fill: true });
    const sheet = activeSheetOf(store.getState());
    expect(getCell(sheet, 0, 1)?.formula).toBe('A1*2');
    expect(getCell(sheet, 1, 1)?.formula).toBe('A2*2');
    expect(getCell(sheet, 2, 1)?.formula).toBe('A3*2');
  });

  it('wraps text typed over several lines', () => {
    const store = createSheetsStore();
    startEdit(store, { text: 'one\ntwo' });
    commitEdit(store);
    const state = store.getState();
    const sheet = activeSheetOf(state);
    expect(getCell(sheet, 0, 0)?.value).toBe('one\ntwo');
    expect(getStyle(state.engine.workbook.styles, styleIdAt(sheet, 0, 0)).wrap).toBe(true);
  });
});

describe('entry followers', () => {
  it('follow an entry in a step of their own, and skip Ctrl+Enter fills', () => {
    const store = createSheetsStore();
    const seen: string[] = [];
    store.getState().set({
      entryFollowers: [
        (follower, { sheetId, row, col, text }) => {
          seen.push(`${String(row)},${String(col)}:${text}`);
          follower.getState().transact('Follow', (tx) => tx.setCell(sheetId, row, col + 1, 'next'));
        },
      ],
    });
    startEdit(store, { text: '5' });
    commitEdit(store);
    expect(seen).toEqual(['0,0:5']);
    store.getState().undo();
    const sheet = activeSheetOf(store.getState());
    expect(getCell(sheet, 0, 1)).toBeUndefined();
    expect(getCell(sheet, 0, 0)?.value).toBe(5);
    startEdit(store, { text: '6' });
    commitEdit(store, { fill: true });
    expect(seen).toHaveLength(1);
  });
});
