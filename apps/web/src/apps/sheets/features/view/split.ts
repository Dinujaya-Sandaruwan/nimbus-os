import { SPLIT_BAR, sheetAxes } from '../../shared/layout/axes';
import { activeRangeOf, isWholeColumns, isWholeRows } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { changeView } from '../../shared/store/view';

/**
 * View > Split, as Excel's: the window splits into up to four panes above
 * and left of the active cell, or at its middle when that cell is at the
 * window's top left. The panes below and right carry on from where the
 * sheet showed, so nothing jumps. Splitting frozen panes unfreezes them.
 */

/** Whether the sheet showing is split. */
export const isSplit = (store: SheetsStore): boolean => {
  const sheet = activeSheetOf(store.getState());
  return !sheet.freeze && !!sheet.split;
};

/** Splits the window, or takes the split away when it has one. */
export function toggleSplit(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  if (isSplit(store) && sheet.split) {
    // The window shows on from the top and left panes.
    const { split } = sheet;
    const { scroll } = state;
    changeView(store, sheet.id, { split: null });
    state.scrollTo(split.x ? split.left : scroll.x, split.y ? split.top : scroll.y);
    return;
  }
  if (sheet.freeze) changeView(store, sheet.id, { freeze: null });
  const { scroll, viewport } = store.getState();
  const range = activeRangeOf(state.selection);
  const { active } = state.selection;
  // Where the active cell's top left sits in the window.
  let x = isWholeRows(range) ? 0 : axes.cols.offset(active.col) - scroll.x;
  let y = isWholeColumns(range) ? 0 : axes.rows.offset(active.row) - scroll.y;
  if (x > viewport.width - SPLIT_BAR) x = 0;
  if (y > viewport.height - SPLIT_BAR) y = 0;
  if (x <= 0 && y <= 0) {
    x = Math.round(viewport.width / 2);
    y = Math.round(viewport.height / 2);
  } else {
    x = Math.max(0, x);
    y = Math.max(0, y);
  }
  changeView(store, sheet.id, { split: { x, y, left: scroll.x, top: scroll.y } });
  // The main pane starts where the bars cut the sheet.
  store.getState().scrollTo(scroll.x + x, scroll.y + y);
}
