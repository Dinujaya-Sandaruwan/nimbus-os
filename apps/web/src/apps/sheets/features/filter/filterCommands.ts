import { dateToSerial } from '../../shared/format/dates';
import { columnName as columnLetters } from '../../shared/model/address';
import type { AutoFilter, FilterCriteria } from '../../shared/model/filter';
import type { Sheet } from '../../shared/model/sheet';
import { showAlert } from '../../shared/store/alert';
import { currentRegion } from '../../shared/store/navigate';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import type { Tx } from '../../shared/store/tx';

import {
  applyAutoFilter,
  clearFilters,
  reapplyAutoFilter,
  setColumnFilter,
  showFilterResult,
  showFilteredRows,
} from './applyFilter';
import { cellLook, filterContext, type FilterContext } from './cellLook';
import { filterPatch, ownedFilter, ownedRange } from './owner';

/** The dialog names the filter commands open; each target is JSON naming the column. */
export const FILTER_MENU = 'filterMenu';
export const CUSTOM_FILTER = 'customFilter';
export const TOP10_FILTER = 'top10Filter';

/** Excel's message when Filter finds no data around the selection. */
export const NO_FILTER_RANGE_MESSAGE =
  "This can't be applied to the selected range. Select a single cell in a range and try again.";

/** Today as a serial date in the workbook's date system. */
function today(date1904: boolean): number {
  const now = new Date();
  return (
    dateToSerial(now.getFullYear(), now.getMonth() + 1, now.getDate(), date1904 ? 1904 : 1900) ?? 0
  );
}

/** What filters read the active workbook's cells with, counting from today. */
export function filterContextOf(store: SheetsStore): FilterContext {
  const { workbook } = store.getState().engine;
  return filterContext(workbook, today(workbook.date1904));
}

/** The text a filter range's header cell shows, or Excel's stand-in for a blank one. */
export function columnName(sheet: Sheet, filter: AutoFilter, col: number, ctx: FilterContext) {
  const text = cellLook(sheet, filter.range.top, filter.range.left + col, ctx).text.trim();
  return text || `Column ${columnLetters(filter.range.left + col)}`;
}

/**
 * Puts a filter and the rows it shows on the sheet in one undoable step.
 * `rows` works on a copy of the sheet's hidden and filtered rows; what it
 * changes is written through the transaction, so SUBTOTAL counts again;
 * `also` makes more changes in the same step. With `table`, the filter is
 * that table's.
 */
export function commitFilter(
  store: SheetsStore,
  label: string,
  sheet: Sheet,
  filter: AutoFilter | undefined,
  rows?: (draft: Sheet) => void,
  also?: (tx: Tx) => void,
  table?: number,
): void {
  const draft: Sheet = {
    ...sheet,
    hiddenRows: new Set(sheet.hiddenRows),
    ...(sheet.filteredRows ? { filteredRows: new Set(sheet.filteredRows) } : {}),
  };
  rows?.(draft);
  const show = [...sheet.hiddenRows].filter((row) => !draft.hiddenRows.has(row));
  const hide = [...draft.hiddenRows].filter((row) => !sheet.hiddenRows.has(row));
  store.getState().transact(label, (tx) => {
    tx.updateSheet(sheet.id, {
      ...filterPatch(sheet, filter, table),
      filteredRows: draft.filteredRows,
    });
    if (show.length) tx.setHidden(sheet.id, 'rows', show, false);
    if (hide.length) tx.setHidden(sheet.id, 'rows', hide, true);
    also?.(tx);
  });
}

/**
 * Data > Filter: turns AutoFilter on over the current region (or the
 * selected rows), or off, showing the rows it hid.
 */
export function toggleAutoFilter(store: SheetsStore): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  if (sheet.autoFilter) {
    commitFilter(store, 'Filter', sheet, undefined, (draft) => showFilteredRows(draft));
    return;
  }
  const [selected] = state.selection.ranges;
  const { active } = state.selection;
  const range =
    selected && state.selection.ranges.length === 1 && selected.bottom > selected.top
      ? selected
      : currentRegion(sheet, active.row, active.col);
  if (!range) {
    showAlert(store, NO_FILTER_RANGE_MESSAGE);
    return;
  }
  commitFilter(store, 'Filter', sheet, { range: { ...range }, columns: [] });
}

/**
 * Data > Clear: shows every row and clears each column's criteria and the
 * sort; with no AutoFilter it shows the rows an Advanced Filter hid.
 */
export function clearAutoFilter(store: SheetsStore): void {
  const sheet = activeSheetOf(store.getState());
  const filter = sheet.autoFilter;
  if (!filter) {
    if (sheet.filteredRows) commitFilter(store, 'Clear Filter', sheet, undefined, showFilteredRows);
    return;
  }
  commitFilter(store, 'Clear Filter', sheet, clearFilters(filter), (draft) =>
    showFilteredRows(draft, filter.range),
  );
}

/** Data > Reapply: takes in rows typed under the range and filters again. */
export function reapplyFilter(store: SheetsStore): void {
  const sheet = activeSheetOf(store.getState());
  if (!sheet.autoFilter) return;
  const result = reapplyAutoFilter(sheet, sheet.autoFilter, filterContextOf(store));
  commitFilter(store, 'Reapply', sheet, result.filter, (draft) => showFilterResult(draft, result));
}

/** Filters column `col` (from 0 in the range) by `criteria`, or clears it when undefined; a table's with `table`. */
export function filterColumn(
  store: SheetsStore,
  col: number,
  criteria: FilterCriteria | undefined,
  table?: number,
): void {
  const sheet = activeSheetOf(store.getState());
  const filter = ownedFilter(sheet, table);
  if (!filter) return;
  const next = setColumnFilter(ownedRange(sheet, filter, table), col, criteria);
  const result = applyAutoFilter(sheet, next, filterContextOf(store));
  commitFilter(
    store,
    criteria ? 'Filter' : 'Clear Filter',
    sheet,
    result.filter,
    (draft) => showFilterResult(draft, result),
    undefined,
    table,
  );
}

/** Which column a filter dialog is for, from its JSON target. */
export function columnOf(target: string | null): number | null {
  if (!target) return null;
  try {
    const value: unknown = JSON.parse(target);
    if (typeof value === 'object' && value !== null && 'col' in value) {
      const { col } = value;
      return typeof col === 'number' ? col : null;
    }
  } catch {
    // Not a filter dialog's target.
  }
  return null;
}

/** Ctrl+Shift+L (Cmd+Shift+L on a Mac) turns AutoFilter on or off, as in Excel. */
export function filterKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return false;
  if (event.code !== 'KeyL' || store.getState().edit) return false;
  toggleAutoFilter(store);
  return true;
}
