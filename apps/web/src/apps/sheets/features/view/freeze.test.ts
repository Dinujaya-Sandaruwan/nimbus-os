import { describe, expect, it } from 'vitest';

import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { freezeFirstColumn, freezeMenu, freezePanes, freezeTopRow, unfreezePanes } from './freeze';

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  return store;
}

const freezeOf = (store: ReturnType<typeof setup>) => activeSheetOf(store.getState()).freeze;

describe('Freeze Panes', () => {
  it('freezes rows above and columns left of the active cell', () => {
    const store = setup();
    store.getState().select(cellSelection(2, 1));
    freezePanes(store);
    expect(freezeOf(store)).toEqual({ rows: 2, cols: 1 });
    expect(store.getState().undoLabel).toBeNull();
  });

  it('freezes only rows for whole rows selected', () => {
    const store = setup();
    store.getState().select(rangeSelection({ top: 3, left: 0, bottom: 3, right: 16383 }));
    freezePanes(store);
    expect(freezeOf(store)).toEqual({ rows: 3, cols: 0 });
  });

  it('freezes at the middle of the window from the top-left cell', () => {
    const store = setup();
    freezePanes(store);
    // 640 by 400 at 64 by 20: the middle is column F, row 11.
    expect(freezeOf(store)).toEqual({ rows: 10, cols: 5 });
  });

  it('freezes the rows in view on a sheet scrolled down', () => {
    const store = setup();
    store.getState().scrollTo(0, 200);
    store.getState().select(cellSelection(15, 0), { reveal: false });
    freezePanes(store);
    expect(freezeOf(store)).toEqual({ rows: 15, cols: 0, top: 10 });
    expect(store.getState().scroll).toEqual({ x: 0, y: 0 });
    unfreezePanes(store);
    expect(freezeOf(store)).toBeNull();
    expect(store.getState().scroll).toEqual({ x: 0, y: 200 });
  });

  it('freezes the top row or first column showing', () => {
    const store = setup();
    store.getState().scrollTo(128, 100);
    freezeTopRow(store);
    expect(freezeOf(store)).toEqual({ rows: 6, cols: 0, top: 5 });
    freezeFirstColumn(store);
    expect(freezeOf(store)).toEqual({ rows: 0, cols: 3, left: 2 });
  });

  it('offers Unfreeze Panes first once frozen', () => {
    const store = setup();
    const first = () => {
      const [entry] = freezeMenu(store);
      return entry && 'label' in entry ? entry.label : '';
    };
    expect(first()).toBe('Freeze Panes');
    freezeTopRow(store);
    expect(first()).toBe('Unfreeze Panes');
  });

  it('keeps the active cell in view below frozen rows', () => {
    const store = setup();
    store.getState().select(cellSelection(4, 0));
    freezePanes(store);
    store.getState().select(cellSelection(40, 0));
    // Rows 5 to 41 show below the four frozen: 400 - 80 pixels is 16 rows.
    expect(store.getState().scroll.y).toBe((41 - 4) * 20 - 320);
  });
});
