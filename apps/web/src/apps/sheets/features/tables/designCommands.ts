import type { ShiftEdit } from '../../shared/engine/adjust';
import { cellRange, type RangeRef } from '../../shared/model/address';
import type { Table } from '../../shared/model/table';
import { shift, shiftProblem } from '../../shared/store/shifting';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { planConvertToRange } from './convert';
import { filterRange } from './edits';
import { setHeaderRow } from './header';
import { tableNameError } from './names';
import { planResize } from './resize';
import { bakedFormat, tableCellFormat } from './styles';
import type { TableToggle } from './TableDesignTab';
import { setTotalsRow, type TableEdit } from './totals';

/**
 * Table Design's commands on a table of the active sheet, each one
 * undoable step: the name, Resize Table, Convert to Range, the Table
 * Style Options and the style.
 */

/**
 * Puts `edit` in place of `table`: shifting cells down first when it says
 * (as the other tables and the sheet's shifters allow), then the table,
 * then its cells, showing the rows a filter it loses had hidden. Answers why not, in Excel's words, when it can't.
 */
export function applyTableEdit(
  store: SheetsStore,
  label: string,
  table: Table,
  edit: TableEdit,
): string | undefined {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const moving: ShiftEdit | undefined = edit.shift && {
    type: 'insert',
    sheetId: sheet.id,
    axis: 'rows',
    at: edit.shift.row,
    count: edit.shift.count,
    span: { start: edit.shift.left, end: edit.shift.right },
  };
  const problem = moving && shiftProblem(sheet, moving, state.shifters);
  if (problem) return problem;
  // A filter going away shows the rows it hid, as Excel does.
  const lost = table.autoFilter && !edit.table.autoFilter ? table.autoFilter.range : undefined;
  const unfiltered = lost
    ? [...(sheet.filteredRows ?? [])].filter((row) => row > lost.top && row <= lost.bottom)
    : [];
  state.transact(label, (tx) => {
    if (unfiltered.length) {
      const filteredRows = new Set(sheet.filteredRows);
      for (const row of unfiltered) filteredRows.delete(row);
      tx.updateSheet(sheet.id, { filteredRows: filteredRows.size ? filteredRows : undefined });
      tx.setHidden(sheet.id, 'rows', unfiltered, false);
    }
    if (moving) shift(tx, moving, state.shifters);
    tx.structure((engine) => {
      const target = sheetOf(engine.workbook, sheet.id);
      target.tables = (target.tables ?? []).map((each) =>
        each.id === table.id ? edit.table : each,
      );
      engine.tablesChanged();
    });
    for (const { row, col, input } of edit.cells) tx.setCell(sheet.id, row, col, input);
  });
  return undefined;
}

/** Table Name: renames the table and every formula naming it, or says why not. */
export function renameTable(store: SheetsStore, table: Table, name: string): string | undefined {
  if (name === table.name) return undefined;
  const error = tableNameError(store.getState().engine.workbook, name, table);
  if (error) return error;
  store
    .getState()
    .transact('Rename Table', (tx) =>
      tx.structure((engine) => engine.renameTable(table.name, name)),
    );
  return undefined;
}

/** Resize Table: the table over `range`, or why not. */
export function resizeTable(store: SheetsStore, table: Table, range: RangeRef): string | undefined {
  const edit = planResize(activeSheetOf(store.getState()), table, range);
  return 'error' in edit ? edit.error : applyTableEdit(store, 'Resize Table', table, edit);
}

/** A table style's name, or none with null, on `table`. */
export function setTableStyle(store: SheetsStore, table: Table, name: string | null): void {
  applyTableEdit(store, 'Table Style', table, {
    table: { ...table, style: { ...table.style, name } },
    cells: [],
  });
}

/** A Table Style Options check box; tells the user, in Excel's words, when it can't. */
export function toggleTable(
  store: SheetsStore,
  table: Table,
  toggle: TableToggle,
  on: boolean,
): string | undefined {
  const sheet = activeSheetOf(store.getState());
  const labels: Record<TableToggle, string> = {
    headerRow: 'Header Row',
    totalsRow: 'Total Row',
    bandedRows: 'Banded Rows',
    firstColumn: 'First Column',
    lastColumn: 'Last Column',
    bandedColumns: 'Banded Columns',
    filterButton: 'Filter Button',
  };
  let edit: TableEdit | { error: string };
  if (toggle === 'headerRow') edit = setHeaderRow(sheet, table, on);
  else if (toggle === 'totalsRow') edit = setTotalsRow(sheet, table, on);
  else if (toggle === 'filterButton') {
    if (!table.headerRow) return undefined;
    const next: Table = { ...table };
    if (on) next.autoFilter = { range: filterRange(table), columns: [] };
    else delete next.autoFilter;
    edit = { table: next, cells: [] };
  } else edit = { table: { ...table, style: { ...table.style, [toggle]: on } }, cells: [] };
  return 'error' in edit ? edit.error : applyTableEdit(store, labels[toggle], table, edit);
}

/**
 * Convert to Range: the table goes, its cells stay with its look as their
 * own formatting, and formulas and names that referred to it take A1
 * references instead.
 */
export function convertToRange(store: SheetsStore, table: Table): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const plan = planConvertToRange(state.engine.workbook, table);
  if (!plan) return;
  state.transact('Convert to Range', (tx) => {
    tx.structure((engine) => {
      for (const { sheetId, tables } of plan.tables)
        sheetOf(engine.workbook, sheetId).tables = tables;
      engine.workbook.names = plan.names;
      engine.tablesChanged();
    });
    for (const { sheetId, row, col, input } of plan.cells) tx.setCell(sheetId, row, col, input);
    // The cells keep the table's look as formatting of their own.
    const { range } = table;
    for (let row = range.top; row <= range.bottom; row++)
      for (let col = range.left; col <= range.right; col++) {
        if (!Object.keys(tableCellFormat(table, row, col)).length) continue;
        tx.patchStyle(sheet.id, [cellRange(row, col)], (style) =>
          bakedFormat(table, row, col, style),
        );
      }
  });
}
