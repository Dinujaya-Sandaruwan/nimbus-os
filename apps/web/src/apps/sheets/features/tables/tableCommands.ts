import { rangeContains, type RangeRef } from '../../shared/model/address';
import { DEFAULT_TABLE_STYLE, tableAt, type TableStyleOptions } from '../../shared/model/table';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { currentRegion, guessHeaders, planCreateTable } from './create';
import { setTableStyle } from './designCommands';

/** The Create Table dialog, opened by name through DialogHost; its target is JSON. */
export const CREATE_TABLE = 'createTable';

/** What the Create Table dialog opens on. */
export interface CreateTableTarget {
  range: RangeRef;
  hasHeaders: boolean;
  /** The style Format as Table picked; the default style without one. */
  style?: string;
}

/** The Create Table dialog's target, from its JSON. */
export function createTableTargetOf(target: string | null): CreateTableTarget | null {
  try {
    const value: unknown = target ? JSON.parse(target) : null;
    return typeof value === 'object' && value !== null && 'range' in value && 'hasHeaders' in value
      ? (value as CreateTableTarget)
      : null;
  } catch {
    return null;
  }
}

/**
 * Insert > Table (Ctrl+T): opens Create Table on the selection when it's
 * one range of several cells, otherwise on the current region around the
 * active cell, guessing whether its first row holds headers. Format as
 * Table opens it with the `style` picked.
 */
export function openCreateTable(store: SheetsStore, style?: string): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { ranges, active } = state.selection;
  const [selected] = ranges;
  const several =
    selected &&
    ranges.length === 1 &&
    (selected.bottom > selected.top || selected.right > selected.left);
  const range = several ? { ...selected } : currentRegion(sheet, active.row, active.col);
  const target: CreateTableTarget = { range, hasHeaders: guessHeaders(sheet, range), style };
  state.openDialog(CREATE_TABLE, JSON.stringify(target));
}

/**
 * Makes a table of `range` on the active sheet in one undoable step:
 * shifting the data down for a header row when it has none, writing the
 * header names, and adding the table. Answers why not, in Excel's words,
 * when it can't.
 */
export function createTable(
  store: SheetsStore,
  range: RangeRef,
  hasHeaders: boolean,
  style?: TableStyleOptions,
): string | undefined {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const plan = planCreateTable(state.engine.workbook, sheet, range, hasHeaders, style);
  if ('error' in plan) return plan.error;
  const { table, cells, shift } = plan;
  state.transact('Create Table', (tx) => {
    tx.structure((engine) => {
      if (shift)
        engine.insertRows(sheet.id, shift.row, shift.count, {
          start: shift.left,
          end: shift.right,
        });
      const target = sheetOf(engine.workbook, sheet.id);
      target.tables = [...(target.tables ?? []), table];
      engine.tablesChanged();
    });
    for (const { row, col, input } of cells) tx.setCell(sheet.id, row, col, input);
  });
  // Excel shows Table Design once the table is made around the active cell.
  const { active } = store.getState().selection;
  if (rangeContains(table.range, active.row, active.col))
    store.getState().set({ tab: 'table-design' });
  return undefined;
}

/** Ctrl+T (Cmd+T on a Mac) opens Create Table, as in Excel. */
export function tableKeyDown(
  store: SheetsStore,
  event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return false;
  if (event.code !== 'KeyT' || store.getState().edit) return false;
  openCreateTable(store);
  return true;
}

/** The style options Format as Table gives a new table of style `name`. */
export function styleNamed(name: string | undefined): TableStyleOptions | undefined {
  return name === undefined ? undefined : { ...DEFAULT_TABLE_STYLE, name };
}

/**
 * Home > Format as Table: gives the table at the active cell the style
 * picked, or opens Create Table to make one in that style.
 */
export function formatAsTable(store: SheetsStore, name: string): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { active } = state.selection;
  const table = tableAt(sheet.tables, active.row, active.col);
  if (!table) {
    openCreateTable(store, name);
    return;
  }
  setTableStyle(store, table, name);
}
