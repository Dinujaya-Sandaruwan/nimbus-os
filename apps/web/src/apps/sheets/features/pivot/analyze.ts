import { showAlert } from '../../shared/store/alert';
import type { SheetsStore } from '../../shared/store/store';

import {
  clearPivot,
  PIVOT_FIELDS_PANE,
  refreshAll,
  refreshCache,
  selectedPivot,
  updatePivot,
  type PivotResult,
} from './commands';
import { PIVOT_FIELD_SETTINGS, PIVOT_VALUE_SETTINGS } from './insert';
import type { PivotHit } from './query';
import type { PivotCell } from './render';
import type { PivotOptionsChange } from './ui/PivotOptionsDialog';

/**
 * PivotTable Analyze's commands on the table at the active cell, each
 * one undoable step: Options, Field Settings, Refresh, Clear All, and
 * the Show group's toggles.
 */

/** The dialog PivotTable Analyze > Options opens. */
export const PIVOT_OPTIONS = 'pivotOptions';

export const PIVOT_NAME_TAKEN = 'A PivotTable report with that name already exists.';
export const PIVOT_NAME_EMPTY = 'The PivotTable name is not valid.';

/** The table at the active cell and the cell of it there, if any. */
export function activePivotCell(
  store: SheetsStore,
): { hit: PivotHit; cell: PivotCell | undefined } | undefined {
  const state = store.getState();
  const hit = selectedPivot(state);
  if (!hit) return undefined;
  const { row, col } = state.selection.active;
  return { hit, cell: hit.render.cells.find((each) => each.row === row && each.col === col) };
}

/** Field Settings: the value field's dialog on a value, else the field's under the active cell. */
export function openActiveFieldSettings(store: SheetsStore): void {
  const active = activePivotCell(store);
  const cell = active?.cell;
  if (!cell) return;
  const open = store.getState().openDialog;
  if (cell.data !== undefined) open(PIVOT_VALUE_SETTINGS, String(cell.data));
  else {
    const field = cell.field ?? cell.dropdown?.field;
    if (field !== undefined) open(PIVOT_FIELD_SETTINGS, String(field));
  }
}

/** PivotTable Options' OK: the name, layout, totals and captions, or why not. */
export function setPivotOptions(
  store: SheetsStore,
  hit: PivotHit,
  change: PivotOptionsChange,
): PivotResult {
  const name = change.name.trim();
  if (!name) return PIVOT_NAME_EMPTY;
  const sheet = store.getState().engine.workbook.sheets.find((each) => each.id === hit.sheetId);
  const taken = (sheet?.pivotTables ?? []).some(
    (table, index) => index !== hit.index && table.name.toUpperCase() === name.toUpperCase(),
  );
  if (taken) return PIVOT_NAME_TAKEN;
  return updatePivot(
    store,
    hit.sheetId,
    hit.index,
    { ...hit.table, ...change, name },
    'PivotTable Options',
  );
}

/** Says a problem in an alert, when there is one. */
function report(store: SheetsStore, problem: PivotResult): void {
  if (problem) showAlert(store, problem);
}

/** Refresh: reads the active table's source again. */
export function refreshActivePivot(store: SheetsStore): void {
  const active = activePivotCell(store);
  if (active) report(store, refreshCache(store, active.hit.table.cacheId));
}

/** Refresh All: every table in the workbook. */
export function refreshAllPivots(store: SheetsStore): void {
  report(store, refreshAll(store));
}

/** Clear All: the active table without fields. */
export function clearActivePivot(store: SheetsStore): void {
  const active = activePivotCell(store);
  if (active) clearPivot(store, active.hit);
}

/** Show > Field Headers or +/- Buttons: turns one of the table's options over. */
export function togglePivotOption(store: SheetsStore, option: 'showHeaders' | 'showDrill'): void {
  const active = activePivotCell(store);
  if (!active) return;
  const { hit } = active;
  const options = { ...hit.table.options, [option]: !hit.table.options[option] };
  report(
    store,
    updatePivot(
      store,
      hit.sheetId,
      hit.index,
      { ...hit.table, options },
      option === 'showHeaders' ? 'Field Headers' : '+/- Buttons',
    ),
  );
}

/** Show > Field List: the PivotTable Fields pane, shown or hidden. */
export function toggleFieldList(store: SheetsStore): void {
  store.getState().togglePane(PIVOT_FIELDS_PANE);
}
