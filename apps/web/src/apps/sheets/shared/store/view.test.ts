import { describe, expect, it } from 'vitest';

import { rangeSelection } from './selection';
import { activeSheetOf, createSheetsStore } from './store';
import { changeView, fitSelectionZoom, showsHeadings, zoomToSelection } from './view';

function setup() {
  const store = createSheetsStore();
  store.getState().set({ viewport: { width: 640, height: 400 } });
  return store;
}

describe('view settings', () => {
  it('hides gridlines and headings without an undo step', () => {
    const store = setup();
    const sheet = activeSheetOf(store.getState());
    const revision = store.getState().revision;
    changeView(store, sheet.id, { showGridlines: false, showHeadings: false });
    expect(sheet.showGridlines).toBe(false);
    expect(showsHeadings(sheet)).toBe(false);
    expect(store.getState().revision).toBeGreaterThan(revision);
    expect(store.getState().undoLabel).toBeNull();
  });
});

describe('Zoom to Selection', () => {
  it('fits the selected cells to the window', () => {
    const store = setup();
    // A1:E10 is 320 by 200 pixels at 100%: twice that fills 640 by 400.
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 9, right: 4 }));
    expect(fitSelectionZoom(store.getState())).toBe(200);
  });

  it('keeps within 10% and 400%', () => {
    const store = setup();
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 0, right: 0 }));
    expect(fitSelectionZoom(store.getState())).toBe(400);
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 999, right: 99 }));
    expect(fitSelectionZoom(store.getState())).toBe(10);
  });

  it('zooms and scrolls the selection to the top left', () => {
    const store = setup();
    store.getState().select(rangeSelection({ top: 20, left: 2, bottom: 29, right: 6 }), {
      reveal: false,
    });
    zoomToSelection(store);
    expect(activeSheetOf(store.getState()).zoom).toBe(200);
    expect(store.getState().scroll).toEqual({ x: 2 * 64 * 2, y: 20 * 20 * 2 });
  });
});
