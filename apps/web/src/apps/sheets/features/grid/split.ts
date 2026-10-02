import { SPLIT_BAR, sheetAxes } from '../../shared/layout/axes';
import type { SheetSplit } from '../../shared/model/sheet';
import { changeView } from '../../shared/store/view';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

/**
 * A split window's own scrolling and bars. The main pane scrolls with the
 * store's scroll; the top panes keep their own place down the sheet and
 * the left ones across it, which only the wheel over them changes.
 */

/** A bar closer than this to the window's edge is dropped, as Excel drops it. */
const EDGE = 12;

/** Scrolls the top panes down by `dy` and the left ones across by `dx`. */
export function scrollSplit(store: SheetsStore, dx: number, dy: number): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const split = sheet.freeze ? null : sheet.split;
  if (!split || (!dx && !dy)) return;
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const left = clamp(split.left + dx, axes.cols.total - split.x);
  const top = clamp(split.top + dy, axes.rows.total - split.y);
  if (left === split.left && top === split.top) return;
  // Only where the panes show changes, so the rows needn't measure again.
  sheet.split = { ...split, left, top };
  state.set({ revision: state.revision + 1 });
}

const clamp = (value: number, max: number) => Math.round(Math.max(0, Math.min(max, value)));

/**
 * Moves a split's bars to `x` and `y` in the cell area, dropping one taken
 * to the edge and the split with both.
 */
export function moveSplit(store: SheetsStore, x: number, y: number): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  if (!sheet.split) return;
  const { width, height } = state.viewport;
  const place = (at: number, size: number) =>
    at < EDGE || at > size - SPLIT_BAR - EDGE ? 0 : Math.round(at);
  const next: SheetSplit = { ...sheet.split, x: place(x, width), y: place(y, height) };
  changeView(store, sheet.id, { split: next.x || next.y ? next : null });
}
