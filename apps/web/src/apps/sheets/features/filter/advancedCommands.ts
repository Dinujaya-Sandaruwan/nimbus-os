import { parseSheetA1, rangeToA1, sheetPrefix, type RangeRef } from '../../shared/model/address';
import { nameIn } from '../../shared/model/workbook';
import { showAlert } from '../../shared/store/alert';
import { currentRegion } from '../../shared/store/navigate';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';
import type { Tx } from '../../shared/store/tx';

import { advancedFilter, type AdvancedFilterRequest } from './advancedFilter';
import type { AdvancedFilterFields } from './AdvancedFilterDialog';
import { showFilterResult, showFilteredRows } from './applyFilter';
import { commitFilter, filterContextOf } from './filterCommands';

/** The dialog name of Data > Advanced. */
export const ADVANCED_FILTER = 'advancedFilter';

/** A range typed in an Advanced Filter box, with or without `=`, `$`s or a sheet. */
export function readRange(text: string): RangeRef | undefined {
  const parsed = parseSheetA1(text.trim().replace(/^=/, '').trim());
  if (!parsed) return undefined;
  const { top, left, bottom, right } = parsed.ref;
  return { top, left, bottom, right };
}

/**
 * What Advanced Filter opens on: the selected rows or the current region
 * as the list, and the sheet's Criteria and Extract names from last time.
 */
export function advancedInitial(store: SheetsStore): AdvancedFilterFields {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { workbook } = state.engine;
  const [selected] = state.selection.ranges;
  const { active } = state.selection;
  const list =
    selected && state.selection.ranges.length === 1 && selected.bottom > selected.top
      ? selected
      : currentRegion(sheet, active.row, active.col);
  const named = (name: string) => {
    const formula = nameIn(workbook, name, sheet.id)?.formula;
    const range = formula === undefined ? undefined : readRange(formula);
    return range ? rangeToA1(range, true) : undefined;
  };
  const criteria = named('Criteria');
  const copyTo = named('Extract');
  return {
    list: list ? rangeToA1(list, true) : '',
    ...(criteria ? { criteria } : {}),
    ...(copyTo ? { copyTo } : {}),
  };
}

/**
 * Runs Advanced Filter in one undoable step: in place it hides the
 * records that fail as filtered rows; copying writes the passing records
 * under the extract's header. Like Excel it names the ranges
 * _FilterDatabase, Criteria and Extract on the sheet.
 */
export function runAdvancedFilter(
  store: SheetsStore,
  request: Omit<AdvancedFilterRequest, 'evaluate'>,
): void {
  const { engine } = store.getState();
  const sheet = activeSheetOf(store.getState());
  const at = request.criteria
    ? { row: request.criteria.top, col: request.criteria.left }
    : { row: 0, col: 0 };
  const evaluate = (formula: string) => {
    const value = engine.evaluate(sheet.id, formula, at);
    return Array.isArray(value) ? (value[0]?.[0] ?? null) : value;
  };
  const result = advancedFilter(sheet, { ...request, evaluate }, filterContextOf(store));
  if ('error' in result) {
    showAlert(store, result.error);
    return;
  }
  const prefix = sheetPrefix(sheet.name);
  const names = { _FilterDatabase: request.list, Criteria: request.criteria };
  const name = (tx: Tx) => {
    for (const [key, range] of Object.entries(names))
      if (range)
        tx.defineName({
          name: key,
          formula: `${prefix}${rangeToA1(range, true)}`,
          scope: sheet.id,
          ...(key === '_FilterDatabase' ? { hidden: true } : {}),
        });
  };
  if (result.kind === 'inPlace') {
    commitFilter(
      store,
      'Advanced Filter',
      sheet,
      sheet.autoFilter,
      (draft) => {
        showFilteredRows(draft, request.list);
        showFilterResult(draft, result);
      },
      name,
    );
    return;
  }
  store.getState().transact('Advanced Filter', (tx) => {
    const { clear } = result;
    for (let row = clear.top; row <= clear.bottom; row++)
      for (let col = clear.left; col <= clear.right; col++) tx.setCell(sheet.id, row, col, null);
    for (const { row, col, value, style } of result.cells) {
      tx.setCell(sheet.id, row, col, value);
      const inherited = sheet.rowStyles.get(row) ?? sheet.colStyles.get(col) ?? 0;
      tx.setStyleId(sheet.id, row, col, style ?? inherited);
    }
    name(tx);
    tx.defineName({
      name: 'Extract',
      formula: `${prefix}${rangeToA1(result.extract, true)}`,
      scope: sheet.id,
    });
  });
}
