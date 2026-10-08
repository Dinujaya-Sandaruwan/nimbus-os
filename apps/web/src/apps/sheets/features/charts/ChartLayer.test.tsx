import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import type { PaneGeometry } from '../../shared/grid/contracts';
import { sheetAxes } from '../../shared/layout/axes';
import { anchorRect, columnLeft, rowTop } from '../../shared/model/anchor';
import { cellSelection } from '../../shared/store/selection';
import {
  activeSheetOf,
  createSheetsStore,
  SheetsContext,
  type SheetsStore,
} from '../../shared/store/store';
import { ChartLayer } from './ChartLayer';
import { draftSelectionChart, insertChart, selectedChart } from './commands';

afterEach(cleanup);
// jsdom has no pointer capture.
Element.prototype.setPointerCapture = () => undefined;

/** The whole sheet as one pane at 100%, scrolled to the top left. */
function paneOf(store: SheetsStore): PaneGeometry {
  const sheet = activeSheetOf(store.getState());
  return {
    sheet,
    axes: sheetAxes(sheet, 0),
    scale: 1,
    rows: { first: 0, last: 60 },
    cols: { first: 0, last: 30 },
    x: (col) => columnLeft(sheet, col),
    y: (row) => rowTop(sheet, row),
    rect: (range) => ({
      left: columnLeft(sheet, range.left),
      top: rowTop(sheet, range.top),
      width: columnLeft(sheet, range.right + 1) - columnLeft(sheet, range.left),
      height: rowTop(sheet, range.bottom + 1) - rowTop(sheet, range.top),
    }),
    width: 1600,
    height: 1000,
  };
}

/** A chart of sales by quarter, inserted and so picked. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  const rows = [
    ['', 'North', 'South'],
    ['Q1', '10', '4'],
    ['Q2', '20', '8'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(sheetId, row, col, text)));
  });
  store.getState().select(cellSelection(0, 0));
  const chart = insertChart(store, draftSelectionChart(store.getState()))!;
  render(
    <SheetsContext.Provider value={store}>
      <ChartLayer pane={paneOf(store)} />
    </SheetsContext.Provider>,
  );
  return { store, chart };
}

describe('ChartLayer', () => {
  it('draws the sheet’s charts at their anchors', () => {
    const { store, chart } = setup();
    const frame = screen.getByRole('figure', { name: 'Chart 1' });
    const rect = anchorRect(activeSheetOf(store.getState()), chart.anchor);
    expect(frame.style.left).toBe(`${String(rect.x)}px`);
    expect(frame.style.width).toBe(`${String(rect.width)}px`);
  });

  it('moves the picked chart by a drag, and lets go of it on Escape', () => {
    const { store, chart } = setup();
    const frame = screen.getByRole('figure', { name: 'Chart 1' });
    const before = anchorRect(activeSheetOf(store.getState()), chart.anchor);
    fireEvent.pointerDown(frame, { button: 0, clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(frame, { clientX: 50, clientY: 30, pointerId: 1 });
    fireEvent.pointerUp(frame, { pointerId: 1 });
    const moved = selectedChart(store.getState())?.chart;
    expect(moved && anchorRect(activeSheetOf(store.getState()), moved.anchor)).toEqual({
      ...before,
      x: before.x + 40,
      y: before.y + 20,
    });
    fireEvent.keyDown(frame, { key: 'Escape' });
    expect(store.getState().drawing).toBeNull();
  });

  it('deletes the picked chart with Delete', () => {
    const { store } = setup();
    fireEvent.keyDown(screen.getByRole('figure', { name: 'Chart 1' }), { key: 'Delete' });
    expect(activeSheetOf(store.getState()).charts).toBeUndefined();
    expect(screen.queryByRole('figure')).toBeNull();
  });
});
