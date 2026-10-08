import { describe, expect, it } from 'vitest';

import { anchorRect } from '../../shared/model/anchor';
import { DEFAULT_PERMISSIONS } from '../../shared/model/protection';
import { ALERT } from '../../shared/store/alert';
import { cellSelection, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';
import {
  chartSource,
  deleteChart,
  deselectChart,
  draftSelectionChart,
  insertChart,
  moveChart,
  selectedChart,
  updateChart,
} from './commands';

/** Sales by quarter in A1:C4 of a new window, with the active cell in it. */
function setup() {
  const store = createSheetsStore();
  const sheetId = store.getState().activeSheet;
  const rows = [
    ['', 'North', 'South'],
    ['Q1', '10', '4'],
    ['Q2', '20', '8'],
    ['Q3', '30', '9'],
  ];
  store.getState().transact('Typing', (tx) => {
    rows.forEach((cells, row) => cells.forEach((text, col) => tx.enter(sheetId, row, col, text)));
  });
  store.getState().select(cellSelection(1, 1));
  const sheet = () => activeSheetOf(store.getState());
  return { store, sheet };
}

describe('chart commands', () => {
  it('reads the current region round a single active cell, or the range selected', () => {
    const { store } = setup();
    expect(chartSource(store.getState()).range).toEqual({ top: 0, left: 0, bottom: 3, right: 2 });
    store.getState().select(rangeSelection({ top: 0, left: 0, bottom: 2, right: 1 }));
    expect(chartSource(store.getState()).range).toEqual({ top: 0, left: 0, bottom: 2, right: 1 });
  });

  it('inserts a chart, picks it, and lets go when a cell is selected', () => {
    const { store, sheet } = setup();
    const chart = insertChart(store, draftSelectionChart(store.getState()))!;
    expect(sheet().charts).toHaveLength(1);
    expect(chart.name).toBe('Chart 1');
    expect(chart.series).toHaveLength(2);
    expect(selectedChart(store.getState())?.chart.id).toBe(chart.id);
    store.getState().select(cellSelection(5, 5));
    expect(selectedChart(store.getState())).toBeUndefined();
  });

  it('gives a second chart its own id', () => {
    const { store, sheet } = setup();
    const first = insertChart(store, draftSelectionChart(store.getState()))!;
    const second = insertChart(store, { ...first, name: '' })!;
    expect(second.id).not.toBe(first.id);
    expect(sheet().charts?.map((each) => each.name)).toEqual(['Chart 1', 'Chart 2']);
  });

  it('changes, moves and deletes a chart, each undoably', () => {
    const { store, sheet } = setup();
    const chart = insertChart(store, draftSelectionChart(store.getState()))!;
    updateChart(store, { ...chart, style: 5 });
    expect(sheet().charts?.[0]?.style).toBe(5);
    moveChart(store, chart.id, { x: 64, y: 40, width: 300, height: 200 });
    const moved = sheet().charts?.[0];
    expect(moved && anchorRect(sheet(), moved.anchor)).toEqual({
      x: 64,
      y: 40,
      width: 300,
      height: 200,
    });
    store.getState().undo();
    expect(sheet().charts?.[0]?.anchor).toEqual(chart.anchor);
    deleteChart(store, chart.id);
    expect(sheet().charts).toBeUndefined();
    expect(store.getState().drawing).toBeNull();
    store.getState().undo();
    expect(sheet().charts).toHaveLength(1);
    store.getState().undo();
    store.getState().undo();
    expect(sheet().charts).toBeUndefined();
  });

  it('lets go of the chart picked', () => {
    const { store } = setup();
    insertChart(store, draftSelectionChart(store.getState()));
    deselectChart(store);
    expect(store.getState().drawing).toBeNull();
  });
});

describe('charts on a protected sheet', () => {
  it('stay as they are unless Edit objects is allowed', () => {
    const { store, sheet } = setup();
    const chart = insertChart(store, draftSelectionChart(store.getState()))!;
    sheet().protection = { allow: { ...DEFAULT_PERMISSIONS } };
    expect(insertChart(store, draftSelectionChart(store.getState()))).toBeUndefined();
    deleteChart(store, chart.id);
    expect(sheet().charts).toHaveLength(1);
    expect(store.getState().dialog).toBe(ALERT);
    sheet().protection = { allow: { ...DEFAULT_PERMISSIONS, objects: true } };
    deleteChart(store, chart.id);
    expect(sheet().charts).toBeUndefined();
  });
});
