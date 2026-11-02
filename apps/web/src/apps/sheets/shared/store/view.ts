import { sheetAxes } from '../layout/axes';
import { boundingRange, type RangeRef } from '../model/address';
import type { Sheet, SheetViewMode } from '../model/sheet';

import { activeRangeOf } from './selection';
import { activeSheetOf, ZOOM_MAX, ZOOM_MIN, type Sheets, type SheetsStore } from './store';

/**
 * How a sheet is shown, as the View tab changes it: gridlines, headings,
 * the workbook view and zoom. As in Excel these aren't edits, so they
 * don't go through Undo; the sheet redraws in its new look at once.
 */

/** A sheet's view settings that View's commands change. */
export type ViewPatch = Partial<
  Pick<Sheet, 'showGridlines' | 'showHeadings' | 'showFormulas' | 'view' | 'freeze' | 'split'>
>;

/** Changes how a sheet shows, redrawing it. */
export function changeView(store: SheetsStore, sheetId: number, patch: ViewPatch): void {
  const state = store.getState();
  const sheet = state.engine.workbook.sheets.find((each) => each.id === sheetId);
  if (!sheet) return;
  Object.assign(sheet, patch);
  state.revisions.touchLayout(sheetId);
  state.set({ revision: state.revision + 1 });
}

/** Whether a sheet shows its row numbers and column letters. */
export const showsHeadings = (sheet: Sheet): boolean => sheet.showHeadings !== false;

/** The box around everything selected. */
function selectionBounds(state: Sheets): RangeRef {
  const [first, ...rest] = state.selection.ranges;
  return rest.reduce(boundingRange, first ?? activeRangeOf(state.selection));
}

/**
 * The zoom at which the selection just fills the window, as Zoom to
 * Selection and the Zoom dialog's Fit selection pick: whole percent, 10
 * to 400.
 */
export function fitSelectionZoom(state: Sheets): number {
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const range = selectionBounds(state);
  const scale = sheet.zoom / 100;
  const width = (axes.cols.offset(range.right + 1) - axes.cols.offset(range.left)) / scale;
  const height = (axes.rows.offset(range.bottom + 1) - axes.rows.offset(range.top)) / scale;
  const { viewport } = state;
  if (width <= 0 || height <= 0 || viewport.width <= 0 || viewport.height <= 0) return sheet.zoom;
  // The window's size at 100%, from its size at the zoom showing.
  const fit = Math.min(viewport.width / width, viewport.height / height) * 100;
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.floor(fit)));
}

/** Zooms so the selection fills the window, and scrolls it to the top left, as Excel does. */
export function zoomToSelection(store: SheetsStore): void {
  const state = store.getState();
  state.setZoom(fitSelectionZoom(state));
  scrollToSelection(store);
}

/** Scrolls the selection's top-left cell to the window's top left. */
export function scrollToSelection(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const axes = sheetAxes(sheet, state.revisions.layout(sheet.id));
  const range = selectionBounds(state);
  const freeze = sheet.freeze;
  const x =
    range.left >= (freeze?.cols ?? 0)
      ? axes.cols.offset(range.left) - axes.cols.offset(freeze?.cols ?? 0)
      : state.scroll.x;
  const y =
    range.top >= (freeze?.rows ?? 0)
      ? axes.rows.offset(range.top) - axes.rows.offset(freeze?.rows ?? 0)
      : state.scroll.y;
  state.scrollTo(x, y);
}

/** View > Workbook Views and the status bar's view buttons: Normal, Page Break Preview or Page Layout. */
export function setWorkbookView(store: SheetsStore, view: SheetViewMode): void {
  const sheet = activeSheetOf(store.getState());
  if ((sheet.view ?? 'normal') === view) return;
  changeView(store, sheet.id, { view: view === 'normal' ? undefined : view });
}

/** The workbook view a sheet shows in. */
export const workbookViewOf = (sheet: Sheet): SheetViewMode =>
  sheet.view === 'pageBreakPreview' ? 'pageBreakPreview' : 'normal';
