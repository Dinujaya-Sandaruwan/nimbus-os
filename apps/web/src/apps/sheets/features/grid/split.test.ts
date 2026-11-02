import { describe, expect, it } from 'vitest';

import { sheetAxes } from '../../shared/layout/axes';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';
import { changeView } from '../../shared/store/view';

import { panesOf } from './panes';
import { moveSplit, scrollSplit } from './split';

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  const sheet = activeSheetOf(store.getState());
  changeView(store, sheet.id, { split: { x: 128, y: 100, left: 0, top: 0 } });
  return store;
}

const splitOf = (store: ReturnType<typeof setup>) => activeSheetOf(store.getState()).split;

describe('a split window', () => {
  it('scrolls its top and left panes on their own', () => {
    const store = setup();
    scrollSplit(store, 64, 40);
    expect(splitOf(store)).toMatchObject({ left: 64, top: 40 });
    scrollSplit(store, -500, 0);
    expect(splitOf(store)).toMatchObject({ left: 0, top: 40 });
    expect(store.getState().scroll).toEqual({ x: 0, y: 0 });
  });

  it('moves its bars, dropping one taken to the edge', () => {
    const store = setup();
    moveSplit(store, 200, 150);
    expect(splitOf(store)).toMatchObject({ x: 200, y: 150 });
    moveSplit(store, 5, 150);
    expect(splitOf(store)).toMatchObject({ x: 0, y: 150 });
    moveSplit(store, 0, 398);
    expect(splitOf(store)).toBeNull();
  });

  it('keeps a cell showing in the top pane from scrolling the main one', () => {
    const store = setup();
    store.getState().scrollTo(0, 2000);
    store.getState().select(cellSelection(2, 0));
    expect(store.getState().scroll.y).toBe(2000);
    store.getState().select(cellSelection(20, 0));
    expect(store.getState().scroll.y).toBe(400);
  });

  it('makes four panes that each show the whole sheet', () => {
    const store = setup();
    store.getState().scrollTo(128, 100);
    const state = store.getState();
    const sheet = activeSheetOf(state);
    const panes = panesOf(sheet, sheetAxes(sheet, 0), state.scroll, 640, 400);
    expect(
      panes.map((pane) => [pane.key, pane.left, pane.top, pane.originX, pane.originY]),
    ).toEqual([
      ['corner', 0, 0, 0, 0],
      ['top', 132, 0, 128, 0],
      ['left', 0, 104, 0, 100],
      ['main', 132, 104, 128, 100],
    ]);
    expect(panes.every((pane) => pane.rowMin === 0 && pane.colMin === 0)).toBe(true);
  });
});
