import { rectAnchor, type PixelRect } from '../../shared/model/anchor';
import type { Chart, ChartPart } from '../../shared/model/charts';
import type { Sheet } from '../../shared/model/sheet';
import { sheetById } from '../../shared/model/workbook';
import { activeSheetOf, type SheetsState, type SheetsStore } from '../../shared/store/store';
import { refuseUnless } from '../../shared/store/guard';
import { activeRangeOf } from '../../shared/store/selection';
import { sheetOf, type Tx } from '../../shared/store/tx';
import type { ChartKind } from './chartKinds';
import { currentRegion } from './detectSeries';
import { draftChart, NEW_CHART_SIZE, type ChartSource } from './insertChart';

/**
 * Charts on a window's sheets: putting one in, changing, moving and
 * deleting it as undoable steps, and which one is picked.
 */

/** The dialogs and pane the app hosts for charts, by the names it knows them by. */
export const INSERT_CHART = 'insertChart';
export const CHANGE_CHART_TYPE = 'changeChartType';
export const SELECT_CHART_DATA = 'selectChartData';
export const FORMAT_CHART_PANE = 'formatChart';

/** The chart picked on the sheet showing, if there is one. */
export function selectedChart(
  state: Pick<SheetsState, 'engine' | 'activeSheet' | 'drawing'>,
): { sheet: Sheet; chart: Chart; part: ChartPart | null } | undefined {
  const { drawing } = state;
  if (drawing?.sheetId !== state.activeSheet) return undefined;
  const sheet = sheetById(state.engine.workbook, drawing.sheetId);
  const chart = sheet?.charts?.find((each) => each.id === drawing.id);
  return sheet && chart && { sheet, chart, part: drawing.part };
}

/** Picks a chart on the sheet showing, and a part of it, or the whole chart for null. */
export function selectChart(store: SheetsStore, id: number, part: ChartPart | null = null): void {
  const { activeSheet } = store.getState();
  store.getState().set({ drawing: { sheetId: activeSheet, id, part } });
}

/** Lets go of the chart picked, handing the keyboard back to the cells. */
export function deselectChart(store: SheetsStore): void {
  if (!store.getState().drawing) return;
  store.getState().set({ drawing: null });
  store.getState().focus();
}

/** Replaces a sheet's charts, undoably, if its protection allows Edit objects. */
function setCharts(tx: Tx, sheetId: number, charts: Chart[]): void {
  const sheet = () => sheetOf(tx.workbook, sheetId);
  refuseUnless(sheet(), 'objects');
  const before = sheet().charts;
  const put = (value: Chart[] | undefined) => {
    sheet().charts = value?.length ? value : undefined;
  };
  put(charts);
  tx.record({ undo: () => put(before), redo: () => put(charts) });
}

/**
 * The data a new chart reads, as Excel takes it: the range selected, or
 * the current region round the active cell when only one cell is.
 */
export function chartSource(state: SheetsState): ChartSource {
  const sheet = activeSheetOf(state);
  const { selection } = state;
  const range = activeRangeOf(selection);
  const single = range.top === range.bottom && range.left === range.right;
  return {
    sheet,
    range: single ? currentRegion(sheet, selection.active.row, selection.active.col) : range,
  };
}

/** Where a new chart goes: the middle of the cells in view, in sheet pixels. */
function newChartAt(state: SheetsState): { x: number; y: number } {
  const { scroll, viewport } = state;
  return {
    x: Math.max(0, Math.round(scroll.x + (viewport.width - NEW_CHART_SIZE.width) / 2)),
    y: Math.max(0, Math.round(scroll.y + (viewport.height - NEW_CHART_SIZE.height) / 2)),
  };
}

/** A chart of the selection's data, not yet on the sheet; Insert Chart starts from it. */
export function draftSelectionChart(state: SheetsState, kind?: ChartKind): Chart {
  const { sheet, range } = chartSource(state);
  return draftChart(state.engine.workbook, sheet, range, newChartAt(state), kind);
}

/** Puts a chart on the sheet showing and picks it, showing Chart Design, with a fresh id in case another took its own. */
export function insertChart(store: SheetsStore, chart: Chart): Chart | undefined {
  const sheetId = store.getState().activeSheet;
  const placed = store.getState().transact('Insert Chart', (tx) => {
    const charts = sheetOf(tx.workbook, sheetId).charts ?? [];
    const taken = new Set(charts.map((each) => each.id));
    const id = taken.has(chart.id) ? Math.max(...taken) + 1 : chart.id;
    const next = { ...chart, id, name: chart.name || `Chart ${String(id)}` };
    setCharts(tx, sheetId, [...charts, next]);
    return next;
  });
  if (!placed) return undefined;
  selectChart(store, placed.id);
  store.getState().set({ tab: 'chart-design' });
  return placed;
}

/** Puts a changed chart in place of the one with its id on the sheet showing. */
export function updateChart(store: SheetsStore, chart: Chart, label = 'Format Chart Area'): void {
  const sheetId = store.getState().activeSheet;
  store.getState().transact(label, (tx) => {
    const charts = sheetOf(tx.workbook, sheetId).charts ?? [];
    if (!charts.some((each) => each.id === chart.id)) return;
    setCharts(
      tx,
      sheetId,
      charts.map((each) => (each.id === chart.id ? chart : each)),
    );
  });
}

/** Moves or sizes a chart to a box on its sheet, in sheet pixels. */
export function moveChart(store: SheetsStore, id: number, rect: PixelRect): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const chart = sheet.charts?.find((each) => each.id === id);
  if (!chart) return;
  const anchor = rectAnchor(sheet, rect, chart.anchor.editAs);
  updateChart(store, { ...chart, anchor }, 'Move Chart');
}

/** Deletes a chart from the sheet showing, letting go of it if it was picked. */
export function deleteChart(store: SheetsStore, id: number): void {
  const sheetId = store.getState().activeSheet;
  store.getState().transact('Delete Chart', (tx) => {
    const charts = sheetOf(tx.workbook, sheetId).charts ?? [];
    setCharts(
      tx,
      sheetId,
      charts.filter((each) => each.id !== id),
    );
  });
  if (store.getState().drawing?.id === id) deselectChart(store);
}
