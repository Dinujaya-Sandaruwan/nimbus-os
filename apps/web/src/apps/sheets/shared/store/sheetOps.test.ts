import { describe, expect, it } from 'vitest';

import { getCell } from '../model/cells';
import { sheetByName } from '../model/workbook';

import {
  copyName,
  copySheet,
  deleteSheet,
  hideSheet,
  insertSheet,
  moveSheet,
  renameSheet,
  setTabColor,
  showNextSheet,
  unhideSheet,
} from './sheetOps';
import { activeSheetOf, createSheetsStore, type SheetsStore } from './store';

const names = (store: SheetsStore) =>
  store.getState().engine.workbook.sheets.map((sheet) => sheet.name);
const showing = (store: SheetsStore) => activeSheetOf(store.getState()).name;

function threeSheets() {
  const store = createSheetsStore();
  insertSheet(store);
  insertSheet(store);
  store.getState().setActiveSheet(1);
  return store;
}

describe('sheet operations', () => {
  it('inserts after the sheet showing and shows the new one, undoably', () => {
    const store = threeSheets();
    expect(names(store)).toEqual(['Sheet1', 'Sheet2', 'Sheet3']);
    insertSheet(store);
    expect(names(store)).toEqual(['Sheet1', 'Sheet4', 'Sheet2', 'Sheet3']);
    expect(showing(store)).toBe('Sheet4');
    store.getState().undo();
    expect(names(store)).toEqual(['Sheet1', 'Sheet2', 'Sheet3']);
    store.getState().redo();
    expect(showing(store)).toBe('Sheet4');
  });

  it('deletes a sheet, showing the next one, but never the last', () => {
    const store = threeSheets();
    store.getState().setActiveSheet(2);
    expect(deleteSheet(store, 2)).toBe(true);
    expect(names(store)).toEqual(['Sheet1', 'Sheet3']);
    expect(showing(store)).toBe('Sheet3');
    store.getState().undo();
    expect(names(store)).toEqual(['Sheet1', 'Sheet2', 'Sheet3']);
    expect(showing(store)).toBe('Sheet2');
    const one = createSheetsStore();
    expect(deleteSheet(one, 1)).toBe(false);
  });

  it('renames a sheet and the formulas that refer to it', () => {
    const store = threeSheets();
    const state = store.getState();
    state.transact('Typing', (tx) => tx.enter(1, 0, 0, '=Sheet2!A1+1'));
    expect(renameSheet(store, 2, 'Data')).toBeNull();
    expect(getCell(activeSheetOf(store.getState()), 0, 0)?.formula).toBe('Data!A1+1');
    expect(renameSheet(store, 3, 'data')).toBe('That name is already taken. Try a different one.');
    expect(renameSheet(store, 3, 'a/b')).toMatch(/invalid name/);
    expect(renameSheet(store, 3, '')).toMatch(/invalid name/);
  });

  it('moves a sheet before the one at an index', () => {
    const store = threeSheets();
    moveSheet(store, 1, 3);
    expect(names(store)).toEqual(['Sheet2', 'Sheet3', 'Sheet1']);
    moveSheet(store, 1, 0);
    expect(names(store)).toEqual(['Sheet1', 'Sheet2', 'Sheet3']);
  });

  it('copies a sheet with its cells, formulas and formats', () => {
    const store = createSheetsStore();
    const state = store.getState();
    state.transact('Typing', (tx) => {
      tx.enter(1, 0, 0, '5');
      tx.enter(1, 1, 0, '=A1*2');
      tx.setColWidth(1, 0, 120);
      tx.patchStyle(1, [{ top: 2, left: 0, bottom: 2, right: 0 }], { bold: true });
    });
    const id = copySheet(store, 1, 1);
    const copy = store.getState().engine.workbook.sheets[1];
    expect(copy?.id).toBe(id);
    expect(copy?.name).toBe('Sheet1 (2)');
    expect(showing(store)).toBe('Sheet1 (2)');
    if (!copy) return;
    expect(getCell(copy, 1, 0)).toMatchObject({ formula: 'A1*2', value: 10 });
    expect(copy.colWidths.get(0)).toBe(120);
    expect(getCell(copy, 2, 0)?.style).toBe(
      getCell(sheetByName(store.getState().engine.workbook, 'Sheet1') ?? copy, 2, 0)?.style,
    );
    store.getState().transact('Typing', (tx) => tx.enter(1, 0, 0, '7'));
    expect(getCell(copy, 1, 0)?.value).toBe(10);
  });

  it('numbers copies of copies', () => {
    const store = createSheetsStore();
    copySheet(store, 1, 1);
    expect(copyName(store.getState().engine.workbook, 'Sheet1 (2)')).toBe('Sheet1 (3)');
  });

  it('colours, hides and unhides tabs', () => {
    const store = threeSheets();
    setTabColor(store, 2, '#FF0000');
    expect(store.getState().engine.workbook.sheets[1]?.tabColor).toBe('#FF0000');
    expect(hideSheet(store, 1)).toBe(true);
    expect(showing(store)).toBe('Sheet2');
    showNextSheet(store, -1);
    expect(showing(store)).toBe('Sheet2');
    unhideSheet(store, 1);
    expect(showing(store)).toBe('Sheet1');
    expect(showNextSheet(store, 1)).toBe(true);
    expect(showing(store)).toBe('Sheet2');
  });
});

describe('a protected workbook structure', () => {
  it('keeps every sheet where and as it is', () => {
    const store = threeSheets();
    store.getState().engine.workbook.protection = { structure: true, windows: false };
    const before = names(store);
    expect(insertSheet(store)).toBeUndefined();
    expect(deleteSheet(store, 2)).toBe(false);
    expect(renameSheet(store, 2, 'Data')).toBeNull();
    moveSheet(store, 2, 0);
    expect(copySheet(store, 2, 3)).toBeNull();
    setTabColor(store, 2, '#FF0000');
    expect(hideSheet(store, 2)).toBe(false);
    expect(names(store)).toEqual(before);
    expect(store.getState().engine.workbook.sheets[1]?.tabColor).toBeNull();
    expect(store.getState().engine.workbook.sheets[1]?.visibility).toBe('visible');
  });
});
