/**
 * Excel tables: making them, their total rows, calculated columns, growth
 * and shifts, styles, `.xlsx` parts and the UI that drives them. The
 * planners are pure: each returns a plan (the changed `Table`, cells to
 * write and, for some, a cell shift) or `{ error }` in Excel's words. The
 * store applies a plan to the sheet, then calls `engine.tablesChanged()`
 * (or `engine.renameTable`/`renameTableColumn` for renames). The
 * components take plain props and callbacks and hold no store.
 *
 * - `planCreateTable(workbook, sheet, range, hasHeaders, style?)` for
 *   Insert > Table, Ctrl+T and Format as Table; `currentRegion` and
 *   `guessHeaders` fill in the Create Table dialog.
 * - `setTotalsRow(sheet, table, on)`, `setTotalsFunction(table, i, fn)`
 *   and `typedTotals(table, i, input)` for the total row.
 * - `planCalculatedColumn(sheet, table, row, col, formula)` after a
 *   formula is typed into a table, `planAutoExpand(sheet, row, col)`
 *   after a value is typed beside or below one.
 * - `shiftTables(tables, shift)` before rows or columns are inserted or
 *   deleted; `planResize(sheet, table, range)` for Resize Table;
 *   `planConvertToRange(workbook, table)` for Convert to Range.
 * - `tableCellFormat(table, row, col, theme?)` is the style a table lays
 *   under a cell's own formatting.
 * - `tablesXlsx` reads and writes tables in `.xlsx` files.
 */
export { allTables, tableNameError, uniqueTableName } from './names';
export type { CellShift, CellWrite } from './edits';
export { currentRegion, guessHeaders, planCreateTable, type CreateTablePlan } from './create';
export {
  setTotalsFunction,
  setTotalsRow,
  SUBTOTAL_CODES,
  TOTALS_MENU,
  totalsFormula,
  typedTotals,
  type SubtotalFunction,
  type TableEdit,
} from './totals';
export { calculatedCells, planCalculatedColumn } from './calculated';
export { planAutoExpand } from './expand';
export { PARTIAL_SHIFT_ERROR, shiftTables, type SheetShift, type TablesShift } from './shift';
export { planResize, RESIZE_ERROR } from './resize';
export { setHeaderRow } from './header';
export { planConvertToRange, type ConvertPlan, type SheetCellWrite } from './convert';
export {
  resolveColor,
  TABLE_STYLE_GROUPS,
  tableCellFormat,
  tableStyleDefinition,
  tableStyleLabel,
  type TableCellFormat,
} from './styles';
export { tablesXlsx } from './xlsx';
export { tableDecorator } from './tableDecorator';

export { CreateTableDialog } from './CreateTableDialog';
export { ResizeTableDialog } from './ResizeTableDialog';
export { ConvertToRangeDialog } from './ConvertToRangeDialog';
export type { DialogResult } from './RangeDialog';
export { TableStyleGallery } from './TableStyleGallery';
export { TableDesignTab, type TableToggle } from './TableDesignTab';
export { TotalRowLayer } from './TotalRowLayer';
export { TotalRowMenu } from './TotalRowMenu';
export {
  CREATE_TABLE,
  createTable,
  formatAsTable,
  openCreateTable,
  tableKeyDown,
  type CreateTableTarget,
} from './tableCommands';
export { CreateTableHost, FormatAsTableButton, InsertTableButton, TableDesign } from './TableHosts';
export { useActiveTable } from './activeTable';
export { tableEntries, useTableEntries } from './tableEntries';
export { tableShifter, useTableShifts } from './tableShifter';
export {
  applyTableEdit,
  convertToRange,
  renameTable,
  resizeTable,
  setTableStyle,
  toggleTable,
} from './designCommands';
