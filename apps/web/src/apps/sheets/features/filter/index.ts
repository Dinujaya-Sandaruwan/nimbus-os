/**
 * AutoFilter and Advanced Filter, deciding which rows pass as Excel does.
 * Nothing here touches a store: the app keeps `sheet.autoFilter`, opens
 * the drop-down and dialogs with plain props, and writes what they hand
 * back inside one engine batch.
 *
 * - `filterContext(workbook, today)` is what every check reads cells
 *   with: styles, theme, date system and today's date.
 * - Turning AutoFilter on sets `sheet.autoFilter = { range:
 *   growFilterRange(sheet, range), columns: [] }`. A header cell with a
 *   button draws `FilterButton` with `filterButtonState(filter, col, name)`.
 * - Its drop-down is `FilterMenu`, given `columnChecklist(...)` and
 *   `columnColors(...)` for the column. `onFilter` hands back criteria:
 *   store `setColumnFilter(filter, col, criteria)`, then
 *   `applyAutoFilter(sheet, filter, ctx)`; write its `filter` back and
 *   pass the rows to `showFilterResult(sheet, result)`. `onCustom` opens
 *   `CustomFilterDialog` (with its preset) and `onTop10` `Top10Dialog`;
 *   `onSort` is the sort feature's job.
 * - Clear is `clearFilters(filter)`, Reapply `reapplyAutoFilter(...)`,
 *   and turning AutoFilter off `showFilteredRows(sheet)` before removing it.
 * - Data > Advanced is `AdvancedFilterDialog`, then
 *   `advancedFilter(sheet, { ...request, evaluate }, ctx)`: in place it
 *   gives rows for `showFilterResult`; copying it gives a range to clear,
 *   cells to write and the `extract` range Excel names Extract.
 * - `filterXlsx` keeps AutoFilter, its criteria and sort in `.xlsx` files.
 */
export {
  EXTRACT_NAME_MESSAGE,
  LIST_RANGE_MESSAGE,
  REFERENCE_MESSAGE,
  advancedFilter,
  type AdvancedFilterRequest,
  type AdvancedFilterResult,
  type ExtractCell,
} from './advancedFilter';
export {
  applyAutoFilter,
  clearFilters,
  dataRows,
  growFilterRange,
  reapplyAutoFilter,
  rowsShownByOthers,
  setColumnFilter,
  showFilterResult,
  showFilteredRows,
  type FilterResult,
} from './applyFilter';
export { describeCriteria, filterButtonState, type FilterButtonState } from './buttonState';
export { filterContext, type FilterContext } from './cellLook';
export { columnChecklist, type Checklist, type ColumnKind } from './checklist';
export { columnColors, type ColumnColors } from './columnColors';
export { type FilterPreset } from './customOperators';
export { filterXlsx } from './filterXlsx';
export { AdvancedFilterDialog, type AdvancedFilterFields } from './AdvancedFilterDialog';
export { CustomFilterDialog } from './CustomFilterDialog';
export { FilterButton } from './FilterButton';
export { FilterMenu, type FilterMenuProps } from './FilterMenu';
export { type FilterMenuActions, type MenuSort } from './filterMenuEntries';
export { Top10Dialog } from './Top10Dialog';
export {
  CUSTOM_FILTER,
  FILTER_MENU,
  NO_FILTER_RANGE_MESSAGE,
  TOP10_FILTER,
  clearAutoFilter,
  columnName,
  columnOf,
  filterColumn,
  filterContextOf,
  filterKeyDown,
  reapplyFilter,
  toggleAutoFilter,
} from './filterCommands';
export { FilterButtons } from './FilterButtons';
export { filterPatch, ownedFilter, ownedRange, tableOf } from './owner';
export { ADVANCED_FILTER, runAdvancedFilter } from './advancedCommands';
export { AdvancedFilterHost, CustomFilterHost, Top10FilterHost } from './FilterDialogHosts';
export {
  AdvancedFilterButton,
  ClearFilterButton,
  FilterToggleButton,
  ReapplyFilterButton,
} from './FilterRibbon';
export {
  filterBySelectedCell,
  selectedCellFilterMenu,
  type SelectedCellFilter,
} from './selectedCellFilter';
