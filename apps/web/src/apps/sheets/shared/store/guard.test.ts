import { describe, expect, it } from 'vitest';

import { cellRange } from '../model/address';
import { DEFAULT_PERMISSIONS, type SheetPermissions } from '../model/protection';

import { ALERT } from './alert';
import { startEdit } from './editing';
import { PROTECTED_MESSAGE } from './guard';
import { cellSelection } from './selection';
import { activeSheetOf, createSheetsStore } from './store';

/** A sheet with B2 unlocked, then protected with `allow` on top of the defaults. */
function setup(allow: Partial<SheetPermissions> = {}) {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  store.getState().transact('Format Cells', (tx) => {
    tx.enter(sheetId, 0, 0, 'kept');
    tx.patchStyle(sheetId, [cellRange(1, 1)], { locked: false });
  });
  activeSheetOf(store.getState()).protection = { allow: { ...DEFAULT_PERMISSIONS, ...allow } };
  const value = (row: number, col: number) => store.getState().engine.getValue(sheetId, row, col);
  return { store, sheetId, value };
}

describe('protected sheets', () => {
  it('refuses a change to a locked cell, saying why', () => {
    const { store, sheetId, value } = setup();
    const undoLabel = store.getState().undoLabel;
    const result = store.getState().transact('Typing', (tx) => {
      tx.enter(sheetId, 0, 0, 'changed');
      return 'done';
    });
    expect(result).toBeUndefined();
    expect(value(0, 0)).toBe('kept');
    expect(store.getState().dialog).toBe(ALERT);
    expect(store.getState().dialogTarget).toBe(PROTECTED_MESSAGE);
    expect(store.getState().undoLabel).toBe(undoLabel);
  });

  it('lets unlocked cells change', () => {
    const { store, sheetId, value } = setup();
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 1, 1, '5'));
    expect(value(1, 1)).toBe(5);
    expect(store.getState().dialog).toBeNull();
  });

  it('takes back the whole change when part of it is refused', () => {
    const { store, sheetId, value } = setup();
    store.getState().transact('Paste', (tx) => {
      tx.enter(sheetId, 1, 1, '5');
      tx.clearContents(sheetId, [cellRange(0, 0)]);
    });
    expect(value(1, 1)).toBeNull();
    expect(value(0, 0)).toBe('kept');
  });

  it('formats locked cells only when Format cells is allowed', () => {
    const bold = (allow: Partial<SheetPermissions>) => {
      const { store, sheetId } = setup(allow);
      store
        .getState()
        .transact('Bold', (tx) => tx.patchStyle(sheetId, [cellRange(0, 0)], { bold: true }));
      return store.getState().dialog;
    };
    expect(bold({})).toBe(ALERT);
    expect(bold({ formatCells: true })).toBeNull();
  });

  it('sizes columns only when Format columns is allowed', () => {
    const { store, sheetId } = setup();
    store.getState().transact('Column Width', (tx) => tx.setColWidth(sheetId, 0, 120));
    expect(activeSheetOf(store.getState()).colWidths.has(0)).toBe(false);
  });

  it('lets cells in an Allow Edit Range without a password change', () => {
    const { store, sheetId, value } = setup();
    activeSheetOf(store.getState()).protectedRanges = [
      { name: 'Range1', ranges: [cellRange(0, 0)] },
    ];
    store.getState().transact('Typing', (tx) => tx.enter(sheetId, 0, 0, 'open'));
    expect(value(0, 0)).toBe('open');
  });

  it('won’t start typing in a locked cell', () => {
    const { store } = setup();
    store.getState().select(cellSelection(0, 0));
    expect(startEdit(store)).toBe(false);
    expect(store.getState().edit).toBeNull();
    expect(store.getState().dialog).toBe(ALERT);
    store.getState().set({ dialog: null });
    store.getState().select(cellSelection(1, 1));
    expect(startEdit(store)).toBe(true);
  });

  it('keeps locked cells from being selected without Select locked cells', () => {
    const { store } = setup({ selectLockedCells: false });
    store.getState().select(cellSelection(1, 1));
    expect(store.getState().selection.active).toEqual({ row: 1, col: 1 });
    store.getState().select(cellSelection(0, 0));
    expect(store.getState().selection.active).toEqual({ row: 1, col: 1 });
  });
});
