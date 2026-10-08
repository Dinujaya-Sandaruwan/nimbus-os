import { intersect, rangeToA1, type RangeRef } from '../../shared/model/address';
import { usedRange } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { startEdit } from '../../shared/store/editing';
import { pointAt } from '../../shared/store/pointing';
import { isSingleCell, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { guessRange, totalsFor } from './guess';

/** AutoSum's functions, in its menu's order. */
export type AutoFunction = 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX' | 'MIN';

export const AUTO_FUNCTIONS: readonly (readonly [AutoFunction, string])[] = [
  ['SUM', 'Sum'],
  ['AVERAGE', 'Average'],
  ['COUNT', 'Count Numbers'],
  ['MAX', 'Max'],
  ['MIN', 'Min'],
];

/** SUBTOTAL's codes, which AutoSum uses over rows a filter hid so they don't count. */
const SUBTOTAL: Record<AutoFunction, number> = { SUM: 9, AVERAGE: 1, COUNT: 2, MAX: 4, MIN: 5 };

function filtered(sheet: Sheet, range: RangeRef): boolean {
  const rows = sheet.filteredRows;
  if (!rows?.size) return false;
  for (const row of rows) if (row >= range.top && row <= range.bottom) return true;
  return false;
}

/** The total's formula over `range`, without its `=`. */
export function totalFormula(sheet: Sheet, fn: AutoFunction, range: RangeRef): string {
  const ref = rangeToA1(range);
  return filtered(sheet, range) ? `SUBTOTAL(${String(SUBTOTAL[fn])},${ref})` : `${fn}(${ref})`;
}

/**
 * Home's AutoSum and Alt+=. With one cell selected it starts a formula
 * there over the numbers it guesses, the range pointed at for the user
 * to change and Enter to put in; with a range selected it writes totals
 * under or beside it straight away, as Excel does.
 */
export function autoSum(store: SheetsStore, fn: AutoFunction = 'SUM'): void {
  const state = store.getState();
  if (state.edit) return;
  const sheet = activeSheetOf(state);
  const { selection } = state;
  if (isSingleCell(selection, sheet.merges)) {
    const { row, col } = selection.active;
    const range = guessRange(sheet, row, col);
    const filteredRange = range && filtered(sheet, range);
    const head = filteredRange ? `=SUBTOTAL(${String(SUBTOTAL[fn])},` : `=${fn}(`;
    startEdit(store, { text: `${head})`, caret: head.length });
    if (range) pointAt(store, range, { row: range.top, col: range.left });
    return;
  }
  const used = usedRange(sheet);
  const totals = selection.ranges.flatMap((range) => {
    const area = used && intersect(range, used);
    return area ? totalsFor(sheet, area) : [];
  });
  if (!totals.length) return;
  state.transact('AutoSum', (tx) => {
    for (const total of totals)
      tx.setCell(sheet.id, total.row, total.col, {
        formula: totalFormula(sheet, fn, total.range),
      });
  });
  // The totals join the selection, as Excel's do.
  const first = selection.ranges[0];
  if (selection.ranges.length === 1 && first) {
    const bottom = Math.max(first.bottom, ...totals.map((total) => total.row));
    const right = Math.max(first.right, ...totals.map((total) => total.col));
    store.getState().select(rangeSelection({ ...first, bottom, right }, selection.active), {
      reveal: false,
    });
  }
}

/** Alt+= in Ready mode. Returns whether it handled the key. */
export function autoSumKeyDown(
  store: SheetsStore,
  event: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; code: string },
): boolean {
  if (!event.altKey || event.ctrlKey || event.metaKey || event.code !== 'Equal') return false;
  if (store.getState().edit) return false;
  autoSum(store);
  return true;
}
