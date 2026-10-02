import type { MenuEntry } from '@/shell/menu/types';

import { scrollStart, sheetAxes } from '../../shared/layout/axes';
import { MAX_COLS, MAX_ROWS } from '../../shared/model/address';
import type { Sheet } from '../../shared/model/sheet';
import { activeRangeOf, isWholeColumns, isWholeRows } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { changeView } from '../../shared/store/view';

/**
 * View > Freeze Panes, as Excel's: rows above and columns left of the
 * active cell stay put while the rest scrolls. Freezing counts from the
 * top-left cell showing, so a sheet scrolled down freezes the rows in
 * view, not the ones scrolled past.
 */

type Freeze = NonNullable<Sheet['freeze']>;

/** The row and column at the top left of the scrolling pane. */
function topLeft(store: SheetsStore): { row: number; col: number } {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const start = scrollStart(sheet, axes);
  const row = axes.rows.nextShown(axes.rows.indexAt(start.y + state.scroll.y));
  const col = axes.cols.nextShown(axes.cols.indexAt(start.x + state.scroll.x));
  // A frozen axis shows from its frozen panes' first row or column.
  return {
    row: sheet.freeze?.rows ? Math.min(row, sheet.freeze.top ?? 0) : row,
    col: sheet.freeze?.cols ? Math.min(col, sheet.freeze.left ?? 0) : col,
  };
}

/** Freezes the sheet showing, keeping what shows where it is. */
function freezeAt(store: SheetsStore, freeze: Freeze | null): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  // What showed at the top left before, as a sheet position.
  const shown = topLeft(store);
  // Freezing takes the place of a split, as in Excel.
  changeView(store, sheet.id, { freeze, split: null });
  if (!freeze) {
    state.scrollTo(axes.cols.offset(shown.col), axes.rows.offset(shown.row));
    return;
  }
  const start = scrollStart(sheet, axes);
  // The scrolling pane carries on from the first row and column not frozen.
  state.scrollTo(
    Math.max(0, axes.cols.offset(Math.max(freeze.cols, shown.col)) - start.x),
    Math.max(0, axes.rows.offset(Math.max(freeze.rows, shown.row)) - start.y),
  );
}

/** A freeze, without the parts that freeze nothing. */
function freezeOf(rows: number, cols: number, top: number, left: number): Freeze | null {
  const frozen: Freeze = { rows: rows > top ? rows : 0, cols: cols > left ? cols : 0 };
  if (!frozen.rows && !frozen.cols) return null;
  if (frozen.rows && top) frozen.top = top;
  if (frozen.cols && left) frozen.left = left;
  return frozen;
}

/**
 * Freeze Panes: at the active cell, or for whole rows or columns selected,
 * above or left of them only. With the active cell at the top left of the
 * window, Excel freezes at the window's middle instead.
 */
export function freezePanes(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const origin = topLeft(store);
  const range = activeRangeOf(state.selection);
  const { active } = state.selection;
  let row = isWholeColumns(range) ? 0 : active.row;
  let col = isWholeRows(range) ? 0 : active.col;
  if (isWholeRows(range)) row = range.top;
  if (isWholeColumns(range)) col = range.left;
  if (row <= origin.row && col <= origin.col) {
    const start = scrollStart(sheet, axes);
    row = axes.rows.indexAt(start.y + state.scroll.y + state.viewport.height / 2);
    col = axes.cols.indexAt(start.x + state.scroll.x + state.viewport.width / 2);
  }
  freezeAt(
    store,
    freezeOf(Math.min(row, MAX_ROWS - 1), Math.min(col, MAX_COLS - 1), origin.row, origin.col),
  );
}

/** Freeze Top Row: the row at the top of the window. */
export function freezeTopRow(store: SheetsStore): void {
  const origin = topLeft(store);
  freezeAt(store, freezeOf(origin.row + 1, 0, origin.row, 0));
}

/** Freeze First Column: the column at the window's left. */
export function freezeFirstColumn(store: SheetsStore): void {
  const origin = topLeft(store);
  freezeAt(store, freezeOf(0, origin.col + 1, 0, origin.col));
}

/** Unfreeze Panes: the sheet scrolls as one again, from what showed at its top left. */
export function unfreezePanes(store: SheetsStore): void {
  freezeAt(store, null);
}

/** Freeze Panes' menu, which offers Unfreeze Panes first while panes are frozen. */
export function freezeMenu(store: SheetsStore): MenuEntry[] {
  const frozen = activeSheetOf(store.getState()).freeze !== null;
  const run = (command: (store: SheetsStore) => void) => () => {
    command(store);
    store.getState().focus();
  };
  return [
    frozen
      ? { label: 'Unfreeze Panes', onSelect: run(unfreezePanes) }
      : { label: 'Freeze Panes', onSelect: run(freezePanes) },
    { label: 'Freeze Top Row', onSelect: run(freezeTopRow) },
    { label: 'Freeze First Column', onSelect: run(freezeFirstColumn) },
  ];
}
