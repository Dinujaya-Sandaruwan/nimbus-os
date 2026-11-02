import { createStore, useStore } from 'zustand';

import type { Changes } from '../../shared/engine/engine';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { isCellError } from '../../shared/model/values';
import { showAlert } from '../../shared/store/alert';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { touchChanges } from '../../shared/store/tx';
import { changeView } from '../../shared/store/view';

/** One tracer: from a cell or range to the formula reading it. */
export interface Arrow {
  from: { top: number; left: number; bottom: number; right: number };
  to: { row: number; col: number };
  /** The range or cell is on another sheet, so the line starts from a sheet mark. */
  offSheet?: boolean;
  /** The cell the arrow starts from holds an error. */
  error?: boolean;
}

interface Tracing {
  sheetId: number;
  /** The window's version when traced: any edit takes the arrows away, as in Excel. */
  version: number;
  arrows: Arrow[];
  /** Cells whose precedents and dependents have been drawn, so another click goes a level out. */
  precedentsOf: Set<string>;
  dependentsOf: Set<string>;
}

const tracings = new WeakMap<SheetsStore, Tracing>();
const changes = createStore(() => ({ count: 0 }));
const announce = () => changes.setState((state) => ({ count: state.count + 1 }));

function currentTracing(store: SheetsStore): Tracing | undefined {
  const tracing = tracings.get(store);
  const state = store.getState();
  return tracing?.version === state.version && tracing.sheetId === state.activeSheet
    ? tracing
    : undefined;
}

/** The arrows showing on `store`'s sheet now. */
export const arrowsOf = (store: SheetsStore): readonly Arrow[] =>
  currentTracing(store)?.arrows ?? [];

/** The arrows showing on `store`'s sheet, redrawing as they change. */
export function useArrows(store: SheetsStore): readonly Arrow[] {
  useStore(changes, (state) => state.count);
  useStore(store, (state) => state.version);
  useStore(store, (state) => state.activeSheet);
  return arrowsOf(store);
}

const NOTHING_TO_TRACE =
  'The active cell contains a formula that doesn’t refer to other cells, or isn’t a formula.';
const NOTHING_DEPENDS = 'No formulas in this workbook refer to the active cell.';

function startTracing(store: SheetsStore): Tracing {
  const existing = currentTracing(store);
  if (existing) return existing;
  const state = store.getState();
  const tracing: Tracing = {
    sheetId: state.activeSheet,
    version: state.version,
    arrows: [],
    precedentsOf: new Set(),
    dependentsOf: new Set(),
  };
  tracings.set(store, tracing);
  return tracing;
}

const cellKey = (row: number, col: number) => `${String(row)}:${String(col)}`;

/**
 * Trace Precedents: arrows into the active cell from what its formula
 * reads. Clicking again goes a level further back, from the arrows'
 * ends that are themselves formulas.
 */
export function tracePrecedents(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { engine } = state;
  const tracing = startTracing(store);
  const { row, col } = state.selection.active;
  const wave: { row: number; col: number }[] = [{ row, col }];
  for (const arrow of tracing.arrows)
    if (!arrow.offSheet)
      for (let r = arrow.from.top; r <= arrow.from.bottom; r++)
        for (let c = arrow.from.left; c <= arrow.from.right; c++)
          if (getCell(sheet, r, c)?.formula !== undefined) wave.push({ row: r, col: c });
  let added = false;
  for (const cell of wave) {
    const key = cellKey(cell.row, cell.col);
    if (tracing.precedentsOf.has(key)) continue;
    tracing.precedentsOf.add(key);
    for (const area of engine.precedents(sheet.id, cell.row, cell.col)) {
      const offSheet = area.sheetId !== sheet.id;
      tracing.arrows.push({
        from: { top: area.top, left: area.left, bottom: area.bottom, right: area.right },
        to: cell,
        offSheet,
        error: !offSheet && areaHasError(sheet, area),
      });
      added = true;
    }
  }
  if (!added && tracing.arrows.length === 0) showAlert(store, NOTHING_TO_TRACE);
  announce();
}

function areaHasError(
  sheet: Sheet,
  area: { top: number; left: number; bottom: number; right: number },
): boolean {
  // Whole columns are looked through only where there are cells.
  for (const [row, cols] of sheet.cells) {
    if (row < area.top || row > area.bottom) continue;
    for (const [col, cell] of cols)
      if (col >= area.left && col <= area.right && isCellError(cell.value)) return true;
  }
  return false;
}

/** Trace Dependents: arrows out to the formulas reading the active cell, a level further each click. */
export function traceDependents(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { engine } = state;
  const tracing = startTracing(store);
  const { row, col } = state.selection.active;
  const wave: { row: number; col: number }[] = [{ row, col }];
  for (const arrow of tracing.arrows) wave.push(arrow.to);
  let added = false;
  for (const cell of wave) {
    const key = cellKey(cell.row, cell.col);
    if (tracing.dependentsOf.has(key)) continue;
    tracing.dependentsOf.add(key);
    for (const reader of engine.dependents(sheet.id, cell.row, cell.col)) {
      const offSheet = reader.sheetId !== sheet.id;
      tracing.arrows.push({
        from: { top: cell.row, left: cell.col, bottom: cell.row, right: cell.col },
        to: offSheet ? cell : { row: reader.row, col: reader.col },
        offSheet,
      });
      added = true;
    }
  }
  if (!added && tracing.arrows.length === 0) showAlert(store, NOTHING_DEPENDS);
  announce();
}

/** Remove Arrows. */
export function removeArrows(store: SheetsStore): void {
  tracings.delete(store);
  announce();
}

/** Show Formulas: this sheet's cells show their formulas rather than their results. */
export function toggleShowFormulas(store: SheetsStore): void {
  const sheet = activeSheetOf(store.getState());
  changeView(store, sheet.id, { showFormulas: !sheet.showFormulas });
}

/**
 * Error Checking: goes to the next cell after the active one holding an
 * error, wrapping round the sheet, and says when there are none.
 */
export function nextError(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  const errors: { row: number; col: number }[] = [];
  for (const [r, cols] of sheet.cells)
    for (const [c, cell] of cols) if (isCellError(cell.value)) errors.push({ row: r, col: c });
  if (errors.length === 0) {
    showAlert(store, 'The error check is complete for the entire sheet.');
    return;
  }
  errors.sort((a, b) => a.row - b.row || a.col - b.col);
  const next =
    errors.find((each) => each.row > row || (each.row === row && each.col > col)) ?? errors[0];
  if (next) state.select(cellSelection(next.row, next.col));
}

// ---- Calculation ----

function redraw(store: SheetsStore, done: Changes): void {
  const state = store.getState();
  touchChanges(state.revisions, done);
  state.set({ revision: state.revision + 1 });
}

/** Calculation Options: Automatic, or only when asked. Going back to Automatic catches up. */
export function setCalculationMode(store: SheetsStore, mode: 'auto' | 'manual'): void {
  const { engine } = store.getState();
  engine.workbook.calc.mode = mode;
  redraw(store, mode === 'auto' ? engine.calculate() : { cells: [], circular: [] });
}

/** Calculate Now (F9): every formula waiting, in the workbook. */
export function calculateNow(store: SheetsStore): void {
  redraw(store, store.getState().engine.calculate());
}

/** Calculate Sheet (Shift+F9): those on the sheet showing. */
export function calculateSheet(store: SheetsStore): void {
  const state = store.getState();
  redraw(store, state.engine.calculateSheet(state.activeSheet));
}

// ---- Keys ----

/** F9, Shift+F9 and Ctrl+`, on the grid. True when the key was one of them. */
export function auditingKeyDown(
  store: SheetsStore,
  event: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean },
): boolean {
  if (event.key === 'F9' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.shiftKey) calculateSheet(store);
    else calculateNow(store);
    return true;
  }
  if (event.key === '`' && (event.ctrlKey || event.metaKey) && !event.altKey) {
    toggleShowFormulas(store);
    return true;
  }
  return false;
}
