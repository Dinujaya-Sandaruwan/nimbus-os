import type { SheetsStore } from './store';
import { activeSheetOf } from './store';

/**
 * Manual page breaks, as Page Break Preview changes them: each is the
 * row or column that starts a new printed page. Every change is undoable.
 */

export type BreakAxis = 'rows' | 'cols';

interface Breaks {
  rows: number[];
  cols: number[];
}

function saveBreaks(store: SheetsStore, label: string, next: Breaks) {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const rows = [...new Set(next.rows)].filter((each) => each > 0).sort((a, b) => a - b);
  const cols = [...new Set(next.cols)].filter((each) => each > 0).sort((a, b) => a - b);
  const before = sheet.pageBreaks ?? { rows: [], cols: [] };
  if (same(rows, before.rows) && same(cols, before.cols)) return;
  state.transact(label, (tx) =>
    tx.updateSheet(sheet.id, {
      pageBreaks: rows.length || cols.length ? { rows, cols } : undefined,
    }),
  );
}

const breaksOf = (store: SheetsStore): Breaks =>
  activeSheetOf(store.getState()).pageBreaks ?? { rows: [], cols: [] };

/**
 * Page Break Preview's dragging: moves the break that starts page `from`
 * to start at `to`, or removes it when `to` is null. A break Excel placed
 * becomes a manual one where it is dropped, as Excel's do.
 */
export function moveBreak(store: SheetsStore, axis: BreakAxis, from: number, to: number | null) {
  const breaks = breaksOf(store);
  const kept = breaks[axis].filter((each) => each !== from);
  if (to !== null) kept.push(to);
  saveBreaks(store, to === null ? 'Remove Page Break' : 'Move Page Break', {
    ...breaks,
    [axis]: kept,
  });
}

const same = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((each, index) => each === b[index]);

/** Page Layout > Breaks > Insert Page Break: new pages from the given row and column. */
export function insertBreaks(store: SheetsStore, row: number | null, col: number | null) {
  const breaks = breaksOf(store);
  saveBreaks(store, 'Insert Page Break', {
    rows: row === null ? breaks.rows : [...breaks.rows, row],
    cols: col === null ? breaks.cols : [...breaks.cols, col],
  });
}

/** Breaks > Remove Page Break: those starting at the given row and column. */
export function removeBreaks(store: SheetsStore, row: number | null, col: number | null) {
  const breaks = breaksOf(store);
  saveBreaks(store, 'Remove Page Break', {
    rows: breaks.rows.filter((each) => each !== row),
    cols: breaks.cols.filter((each) => each !== col),
  });
}

/** Breaks > Reset All Page Breaks. */
export function resetBreaks(store: SheetsStore) {
  saveBreaks(store, 'Reset All Page Breaks', { rows: [], cols: [] });
}
