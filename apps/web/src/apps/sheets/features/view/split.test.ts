import { describe, expect, it } from 'vitest';

import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { freezeTopRow } from './freeze';
import { isSplit, toggleSplit } from './split';

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  return store;
}

const splitOf = (store: ReturnType<typeof setup>) => activeSheetOf(store.getState()).split;

describe('Split', () => {
  it('splits above and left of the active cell, the main pane carrying on', () => {
    const store = setup();
    store.getState().select(cellSelection(5, 2));
    toggleSplit(store);
    expect(splitOf(store)).toEqual({ x: 128, y: 100, left: 0, top: 0 });
    expect(store.getState().scroll).toEqual({ x: 128, y: 100 });
    expect(isSplit(store)).toBe(true);
  });

  it('splits at the middle from the top-left cell', () => {
    const store = setup();
    toggleSplit(store);
    expect(splitOf(store)).toMatchObject({ x: 320, y: 200 });
  });

  it('splits only across for whole rows', () => {
    const store = setup();
    store.getState().select(rangeSelection({ top: 3, left: 0, bottom: 3, right: 16383 }));
    toggleSplit(store);
    expect(splitOf(store)).toMatchObject({ x: 0, y: 60 });
  });

  it('takes the split away, showing on from the top pane', () => {
    const store = setup();
    store.getState().select(cellSelection(5, 0));
    toggleSplit(store);
    toggleSplit(store);
    expect(splitOf(store)).toBeNull();
    expect(store.getState().scroll).toEqual({ x: 0, y: 0 });
    expect(isSplit(store)).toBe(false);
  });

  it('unfreezes panes it splits', () => {
    const store = setup();
    freezeTopRow(store);
    store.getState().select(cellSelection(5, 2));
    toggleSplit(store);
    const sheet = activeSheetOf(store.getState());
    expect(sheet.freeze).toBeNull();
    expect(sheet.split).toMatchObject({ x: 128, y: 100 });
  });
});
