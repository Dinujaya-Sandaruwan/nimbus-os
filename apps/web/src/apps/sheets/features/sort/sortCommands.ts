import type { Sheet } from '../../shared/model/sheet';
import type { SortState } from '../../shared/model/sort';
import { showAlert } from '../../shared/store/alert';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { quickSortState, type QuickSort } from './quickSort';
import { guessHeader, sortTarget, type SortTarget } from './region';
import { sortRange, type SortResult } from './sort';

/** The dialog names the sort commands open. */
export const SORT_DIALOG = 'sort';
export const SORT_WARNING = 'sortWarning';

/** What Sort Warning goes on to: a one-click sort, or the Sort dialog. */
export interface SortWarningTarget {
  target: SortTarget;
  then: QuickSort | 'dialog';
}

/**
 * Writes a sort inside one undoable step: each moved cell's contents and
 * own style, the merges that moved with them, and the sort state on the
 * table, AutoFilter or sheet it belongs to.
 */
export function writeSort(
  store: SheetsStore,
  sheet: Sheet,
  result: SortResult,
  owner?: SortTarget['owner'],
): void {
  store.getState().transact('Sort', (tx) => {
    for (const { row, col, input, style } of result.cells) {
      tx.setCell(sheet.id, row, col, input);
      const inherited = sheet.rowStyles.get(row) ?? sheet.colStyles.get(col) ?? 0;
      tx.setStyleId(sheet.id, row, col, style ?? inherited);
    }
    tx.setMerges(sheet.id, result.merges);
    if (owner?.kind === 'table') {
      const tables = (sheet.tables ?? []).map((table) =>
        table.name === owner.table.name ? { ...table, sort: result.state } : table,
      );
      tx.updateSheet(sheet.id, { tables });
    } else if (owner?.kind === 'autoFilter' && sheet.autoFilter) {
      tx.updateSheet(sheet.id, { autoFilter: { ...sheet.autoFilter, sort: result.state } });
    } else tx.updateSheet(sheet.id, { sortState: result.state });
  });
}

/** Sorts the active sheet by `state`, or says why it can't. */
export function applySort(store: SheetsStore, state: SortState, owner?: SortTarget['owner']): void {
  const sheet = activeSheetOf(store.getState());
  const { workbook } = store.getState().engine;
  const result = sortRange(sheet, state, { styles: workbook.styles, theme: workbook.theme });
  if ('error' in result) showAlert(store, result.error);
  else writeSort(store, sheet, result, owner);
}

/** Sorts `target` on the active cell's column, as Sort A to Z and the rest do. */
export function runQuickSort(store: SheetsStore, target: SortTarget, kind: QuickSort): void {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { styles } = state.engine.workbook;
  applySort(
    store,
    quickSortState(sheet, target, state.selection.active, kind, { styles }),
    target.owner,
  );
}

/** The range a sort of the selection works on, or null after saying why there's none. */
function targetOf(store: SheetsStore): SortTarget | null {
  const state = store.getState();
  const found = sortTarget(
    activeSheetOf(state),
    state.selection.ranges,
    state.engine.workbook.styles,
  );
  if ('error' in found) {
    showAlert(store, found.error);
    return null;
  }
  return found;
}

/** `target` grown to the current region Sort Warning offered, its header guessed again. */
export function expandTarget(store: SheetsStore, target: SortTarget): SortTarget {
  if (!target.expanded) return target;
  const state = store.getState();
  const range = target.expanded;
  return { range, header: guessHeader(activeSheetOf(state), range, state.engine.workbook.styles) };
}

/** Goes on from Sort Warning (or straight on when there's no data beside the selection). */
export function continueSort(store: SheetsStore, { target, then }: SortWarningTarget): void {
  if (then === 'dialog') store.getState().openDialog(SORT_DIALOG, JSON.stringify(target));
  else runQuickSort(store, target, then);
}

/** Sort A to Z, Z to A and by colour or icon: on the selection, asking first when data lies beside it. */
export function quickSort(store: SheetsStore, kind: QuickSort): void {
  const target = targetOf(store);
  if (!target) return;
  if (target.expanded)
    store.getState().openDialog(SORT_WARNING, JSON.stringify({ target, then: kind }));
  else runQuickSort(store, target, kind);
}

/** Data > Sort: opens the Sort dialog on the selection, asking first when data lies beside it. */
export function openSortDialog(store: SheetsStore): void {
  const target = targetOf(store);
  if (!target) return;
  if (target.expanded)
    store.getState().openDialog(SORT_WARNING, JSON.stringify({ target, then: 'dialog' }));
  else store.getState().openDialog(SORT_DIALOG, JSON.stringify(target));
}
