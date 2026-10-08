import { describe, expect, it } from 'vitest';

import { getValue } from '../../shared/model/cells';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import {
  FIND_DIALOG,
  findKeyDown,
  findStep,
  GO_TO_DIALOG,
  replaceEvery,
  replaceStep,
} from './find';
import { DEFAULT_FIND } from './search';

function book() {
  const store = createSheetsStore();
  const state = store.getState();
  const sheet = activeSheetOf(state);
  state.transact('x', (tx) => {
    tx.setCell(sheet.id, 0, 0, 'cat');
    tx.setCell(sheet.id, 2, 1, 'Cats');
    tx.setCell(sheet.id, 5, 0, 'dog');
    tx.setCell(sheet.id, 6, 3, 'catalog');
  });
  return { store, sheet };
}

const cat = { ...DEFAULT_FIND, what: 'cat' };
const keys = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, code: '', key: '' };

describe('Find and Replace', () => {
  it('goes to each match in turn and round again', () => {
    const { store } = book();
    findStep(store, cat);
    expect(store.getState().selection.active).toEqual({ row: 2, col: 1 });
    findStep(store, cat);
    findStep(store, cat);
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
    findStep(store, cat, true);
    expect(store.getState().selection.active).toEqual({ row: 6, col: 3 });
  });

  it('moves the active cell inside a selection being searched', () => {
    const { store } = book();
    const ranges = [{ top: 0, left: 0, bottom: 5, right: 2 }];
    store
      .getState()
      .select({ ranges, active: { row: 0, col: 0 }, activeRange: 0, anchor: { row: 0, col: 0 } });
    findStep(store, cat);
    expect(store.getState().selection).toMatchObject({ ranges, active: { row: 2, col: 1 } });
    findStep(store, cat);
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
  });

  it('finds before replacing, then replaces and moves on', () => {
    const { store, sheet } = book();
    store.getState().select({ ...store.getState().selection, active: { row: 5, col: 0 } });
    expect(replaceStep(store, cat, 'bat')).toBe('found');
    expect(store.getState().selection.active).toEqual({ row: 6, col: 3 });
    expect(replaceStep(store, cat, 'bat')).toBe('replaced');
    expect(getValue(sheet, 6, 3)).toBe('batalog');
    expect(store.getState().selection.active).toEqual({ row: 0, col: 0 });
  });

  it('replaces all as one step to undo', () => {
    const { store, sheet } = book();
    expect(replaceEvery(store, cat, '7')).toBe(3);
    expect(getValue(sheet, 0, 0)).toBe(7);
    expect(getValue(sheet, 2, 1)).toBe('7s');
    expect(replaceEvery(store, { ...cat, what: 'zebra' }, 'x')).toBe(0);
    store.getState().undo();
    expect(getValue(sheet, 0, 0)).toBe('cat');
    expect(getValue(sheet, 6, 3)).toBe('catalog');
  });

  it('opens Find, Replace and Go To from the keyboard', () => {
    const { store } = book();
    expect(findKeyDown(store, { ...keys, ctrlKey: true, code: 'KeyH' })).toBe(true);
    expect(store.getState()).toMatchObject({ dialog: FIND_DIALOG, dialogTarget: 'replace' });
    expect(findKeyDown(store, { ...keys, key: 'F5' })).toBe(true);
    expect(store.getState().dialog).toBe(GO_TO_DIALOG);
    expect(findKeyDown(store, { ...keys, ctrlKey: true, code: 'KeyB' })).toBe(false);
  });
});
