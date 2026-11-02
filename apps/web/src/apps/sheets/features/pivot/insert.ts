import type { PivotSource, PivotTable } from '../../shared/model/pivot';
import { showAlert } from '../../shared/store/alert';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { INVALID_REFERENCE, nextCacheId, nextPivotName, PivotSourceError } from './cache';
import { createPivot, proposedSource, tableResolver, type PivotResult } from './commands';
import { newPivot, type NewPivot } from './definition';
import { parseSourceText } from './sourceText';

/**
 * Insert > PivotTable and Recommended PivotTables on the active sheet:
 * the dialogs they open, the source they propose and the table they put
 * on a new sheet.
 */

/** The dialog names the PivotTable commands open; the settings' target is the field's number. */
export const PIVOT_CREATE = 'pivotCreate';
export const PIVOT_RECOMMENDED = 'pivotRecommended';
export const PIVOT_FIELD_SETTINGS = 'pivotFieldSettings';
export const PIVOT_VALUE_SETTINGS = 'pivotValueSettings';

/** Every table name in the workbook, which a source may name. */
export function tableNames(store: SheetsStore): string[] {
  return store
    .getState()
    .engine.workbook.sheets.flatMap((sheet) => (sheet.tables ?? []).map((table) => table.name));
}

/** What a PivotTable would read from the selection: its source and the empty table, or why not. */
export function draftPivot(
  store: SheetsStore,
): { source: PivotSource; made: NewPivot } | { error: string } {
  const state = store.getState();
  const book = state.engine.workbook;
  const source = parseSourceText(
    proposedSource(state),
    activeSheetOf(state).name,
    tableNames(store),
  );
  if (!source) return { error: INVALID_REFERENCE };
  try {
    const made = newPivot(
      book,
      source,
      { row: 2, col: 0 },
      nextPivotName(book),
      nextCacheId(book),
      tableResolver(book),
    );
    return { source, made };
  } catch (error) {
    if (error instanceof PivotSourceError) return { error: error.message };
    throw error;
  }
}

/** Recommended PivotTables: opens its dialog, or says why the selection can't feed one. */
export function openRecommendedPivots(store: SheetsStore): void {
  const draft = draftPivot(store);
  if ('error' in draft) showAlert(store, draft.error);
  else store.getState().openDialog(PIVOT_RECOMMENDED);
}

/** A recommended (or blank) layout put on a new sheet before the active one. */
export function insertRecommendedPivot(
  store: SheetsStore,
  source: PivotSource,
  table: PivotTable,
): PivotResult {
  return createPivot(store, source, undefined, (_cache, fresh) => ({
    ...table,
    name: fresh.name,
    cacheId: fresh.cacheId,
    location: fresh.location,
  }));
}
