import { describe, expect, it } from 'vitest';

import { MAX_COLS, MAX_ROWS, parseA1, rangeToA1, type RangeRef } from '../model/address';

import { currentRegion, navigateByKey, type NavKeys } from './navigate';
import { cellSelection, rangeSelection } from './selection';
import { createSheetsStore, type SheetsStore } from './store';

const r = (a1: string): RangeRef => {
  const ref = parseA1(a1);
  if (!ref) throw new Error(a1);
  return { top: ref.top, left: ref.left, bottom: ref.bottom, right: ref.right };
};

function setup(entries: Record<string, string> = {}): SheetsStore {
  const store = createSheetsStore();
  const state = store.getState();
  state.set({ viewport: { width: 640, height: 400 } });
  state.transact('Typing', (tx) => {
    for (const [a1, text] of Object.entries(entries)) {
      const at = r(a1);
      tx.enter(state.activeSheet, at.top, at.left, text);
    }
  });
  return store;
}

function press(store: SheetsStore, key: string, mods: Partial<NavKeys> = {}): boolean {
  return navigateByKey(store, {
    key,
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...mods,
  });
}

const selected = (store: SheetsStore) =>
  store
    .getState()
    .selection.ranges.map((range) => rangeToA1(range))
    .join(',');
const active = (store: SheetsStore) => {
  const { row, col } = store.getState().selection.active;
  return rangeToA1({ top: row, left: col, bottom: row, right: col });
};

describe('navigateByKey', () => {
  it('moves with the arrows, stopping at the sheet’s edge and passing hidden rows', () => {
    const store = setup();
    expect(press(store, 'ArrowLeft')).toBe(true);
    expect(active(store)).toBe('A1');
    const { activeSheet } = store.getState();
    store.getState().transact('Hide', (tx) => tx.setHidden(activeSheet, 'rows', [1, 2], true));
    press(store, 'ArrowDown');
    expect(active(store)).toBe('A4');
    press(store, 'ArrowUp');
    expect(active(store)).toBe('A1');
    expect(press(store, 'x')).toBe(false);
  });

  it('selects a merged area whole and leaves it from its far side', () => {
    const store = setup();
    const { activeSheet } = store.getState();
    store.getState().transact('Merge', (tx) => tx.setMerges(activeSheet, [r('B1:C3')]));
    press(store, 'ArrowRight');
    expect(selected(store)).toBe('B1:C3');
    expect(active(store)).toBe('B1');
    press(store, 'ArrowRight');
    expect(active(store)).toBe('D1');
    press(store, 'ArrowLeft');
    press(store, 'ArrowDown');
    expect(active(store)).toBe('B4');
  });

  it('jumps to the edge of the data with Ctrl, and extends there with Shift', () => {
    const store = setup({ A1: '1', A2: '2', A3: '3', A7: '7' });
    press(store, 'ArrowDown', { ctrlKey: true });
    expect(active(store)).toBe('A3');
    press(store, 'ArrowDown', { ctrlKey: true });
    expect(active(store)).toBe('A7');
    press(store, 'ArrowDown', { ctrlKey: true });
    expect(active(store)).toBe(`A${MAX_ROWS}`);
    press(store, 'Home', { ctrlKey: true });
    press(store, 'ArrowDown', { ctrlKey: true, shiftKey: true });
    expect(selected(store)).toBe('A1:A3');
    press(store, 'ArrowRight', { shiftKey: true });
    expect(selected(store)).toBe('A1:B3');
    press(store, 'ArrowUp', { shiftKey: true });
    expect(selected(store)).toBe('A1:B2');
    expect(active(store)).toBe('A1');
    press(store, 'Backspace', { shiftKey: true });
    expect(selected(store)).toBe('A1');
  });

  it('goes home to the first unfrozen cell and to the end of the used range', () => {
    const store = setup({ D9: 'x', F2: 'y' });
    store.getState().select(cellSelection(5, 5));
    press(store, 'End', { ctrlKey: true });
    expect(active(store)).toBe('F9');
    press(store, 'Home');
    expect(active(store)).toBe('A9');
    const { activeSheet } = store.getState();
    store
      .getState()
      .transact('Freeze', (tx) => tx.updateSheet(activeSheet, { freeze: { rows: 1, cols: 1 } }));
    press(store, 'Home', { ctrlKey: true });
    expect(active(store)).toBe('B2');
  });

  it('pages down by the rows showing, scrolling with it', () => {
    const store = setup();
    press(store, 'PageDown');
    expect(active(store)).toBe('A21');
    expect(store.getState().scroll.y).toBe(400);
    press(store, 'PageUp');
    expect(active(store)).toBe('A1');
    expect(store.getState().scroll.y).toBe(0);
    press(store, 'PageDown', { altKey: true });
    expect(active(store)).toBe('K1');
  });

  it('moves on with Enter and Tab, inside the selection when there is one', () => {
    const store = setup();
    press(store, 'Enter');
    expect(active(store)).toBe('A2');
    press(store, 'Tab');
    expect(active(store)).toBe('B2');
    press(store, 'Tab', { shiftKey: true });
    expect(active(store)).toBe('A2');
    store.getState().select(rangeSelection(r('A1:B2')));
    press(store, 'Enter');
    press(store, 'Enter');
    expect(active(store)).toBe('B1');
    expect(selected(store)).toBe('A1:B2');
  });

  it('brings Enter back to the column a run of Tabs began in', () => {
    const store = setup();
    store.getState().select(cellSelection(4, 1));
    press(store, 'Tab');
    press(store, 'Tab');
    expect(active(store)).toBe('D5');
    press(store, 'Enter');
    expect(active(store)).toBe('B6');
    press(store, 'Enter');
    expect(active(store)).toBe('B7');
  });

  it('forgets the run of Tabs once the selection moves another way', () => {
    const store = setup();
    store.getState().select(cellSelection(4, 1));
    press(store, 'Tab');
    press(store, 'ArrowDown');
    press(store, 'Enter');
    expect(active(store)).toBe('C7');

    store.getState().select(cellSelection(0, 0));
    press(store, 'Tab');
    store.getState().select(cellSelection(9, 5));
    press(store, 'Enter');
    expect(active(store)).toBe('F11');
  });

  it('selects whole rows, columns, the data around the cell and then everything', () => {
    const store = setup({ B2: '1', C3: '2', E5: 'apart' });
    store.getState().select(cellSelection(1, 1));
    press(store, ' ', { shiftKey: true });
    expect(store.getState().selection.ranges[0]).toEqual({
      top: 1,
      bottom: 1,
      left: 0,
      right: MAX_COLS - 1,
    });
    store.getState().select(cellSelection(1, 1));
    press(store, ' ', { ctrlKey: true });
    expect(store.getState().selection.ranges[0]).toEqual({
      top: 0,
      bottom: MAX_ROWS - 1,
      left: 1,
      right: 1,
    });
    store.getState().select(cellSelection(1, 1));
    press(store, 'a', { ctrlKey: true });
    expect(selected(store)).toBe('B2:C3');
    expect(active(store)).toBe('B2');
    press(store, 'a', { ctrlKey: true });
    expect(store.getState().selection.ranges[0]).toEqual({
      top: 0,
      left: 0,
      bottom: MAX_ROWS - 1,
      right: MAX_COLS - 1,
    });
  });
});

describe('currentRegion', () => {
  it('grows over touching cells, corners included, and is undefined round an empty cell', () => {
    const store = setup({ B2: '1', C3: '2', D3: '3', F9: 'far' });
    const sheet = store.getState().engine.workbook.sheets[0]!;
    expect(currentRegion(sheet, 1, 1)).toEqual(r('B2:D3'));
    expect(currentRegion(sheet, 1, 3)).toEqual(r('B2:D3'));
    expect(currentRegion(sheet, 20, 20)).toBeUndefined();
  });
});
