import type { PivotFieldOptions, PivotLayout, PivotTable } from '../../shared/model/pivot';
import { showAlert } from '../../shared/store/alert';
import type { SheetsStore } from '../../shared/store/store';

import { selectedPivot, updatePivot } from './commands';

/**
 * PivotTable Design's commands on the table at the active cell, each one
 * undoable step. Layout choices apply to every field, as Excel's do.
 */

/** Subtotals: Do Not Show, at the Bottom or at the Top of each group. */
export type SubtotalPlacement = 'none' | 'bottom' | 'top';

/** Grand Totals: which of the row and column totals show. */
export interface GrandTotals {
  rows: boolean;
  cols: boolean;
}

/** The PivotTable Style Options check boxes. */
export type PivotStyleOption = 'rowHeaders' | 'colHeaders' | 'rowStripes' | 'colStripes';

/** Puts a changed copy of the active table in its place, or says why not. */
function change(store: SheetsStore, label: string, edit: (table: PivotTable) => PivotTable): void {
  const hit = selectedPivot(store.getState());
  if (!hit) return;
  const problem = updatePivot(store, hit.sheetId, hit.index, edit(hit.table), label);
  if (problem) showAlert(store, problem);
}

/** Every field with the same change. */
function eachField(
  store: SheetsStore,
  label: string,
  patch: (field: PivotFieldOptions) => Partial<PivotFieldOptions>,
): void {
  change(store, label, (table) => ({
    ...table,
    fields: table.fields.map((field) => ({ ...field, ...patch(field) })),
  }));
}

/** Where the active table's subtotals show, read from its first row field. */
export function subtotalPlacement(table: PivotTable): SubtotalPlacement {
  const field = table.fields[table.rows.find((each) => each >= 0) ?? -1] ?? table.fields[0];
  if (!field || field.subtotals === 'none') return 'none';
  return field.subtotalTop ? 'top' : 'bottom';
}

/** Design > Subtotals. Turning them on brings back Automatic on fields that had none. */
export function setSubtotals(store: SheetsStore, placement: SubtotalPlacement): void {
  eachField(store, 'Subtotals', (field) =>
    placement === 'none'
      ? { subtotals: 'none' }
      : {
          subtotals: field.subtotals === 'none' ? 'automatic' : field.subtotals,
          subtotalTop: placement === 'top',
        },
  );
}

/** Design > Grand Totals. */
export function setGrandTotals(store: SheetsStore, { rows, cols }: GrandTotals): void {
  change(store, 'Grand Totals', (table) => ({
    ...table,
    rowGrandTotals: rows,
    colGrandTotals: cols,
  }));
}

/** Design > Report Layout's form: Compact, Outline or Tabular. */
export function setReportLayout(store: SheetsStore, layout: PivotLayout): void {
  eachField(store, 'Report Layout', () => ({ layout }));
}

/** Design > Report Layout > Repeat All Item Labels, or Do Not Repeat Item Labels. */
export function setRepeatLabels(store: SheetsStore, repeat: boolean): void {
  eachField(store, 'Report Layout', () => ({ repeatLabels: repeat }));
}

/** Design > Blank Rows: a blank line after each item, or none. */
export function setBlankRows(store: SheetsStore, blank: boolean): void {
  eachField(store, 'Blank Rows', () => ({ blankRow: blank }));
}

/** Design > PivotTable Style Options: one check box turned on or off. */
export function setStyleOption(store: SheetsStore, option: PivotStyleOption, on: boolean): void {
  change(store, 'PivotTable Style Options', (table) => ({
    ...table,
    style: { ...table.style, [option]: on },
  }));
}

/** Design > PivotTable Styles: a style by name, or '' for None. */
export function setPivotStyle(store: SheetsStore, name: string): void {
  change(store, 'PivotTable Style', (table) => ({ ...table, style: { ...table.style, name } }));
}
