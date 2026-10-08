import type { SheetsStore } from '../../shared/store/store';
import { activeSheetOf } from '../../shared/store/store';

/**
 * Page Break Preview's dragging: a break dragged to another row or column
 * becomes a manual break there, as Excel turns automatic breaks it moves
 * into manual ones; one dragged off the printed area goes away.
 */

export type BreakAxis = 'rows' | 'cols';

/**
 * Moves the break that starts page `from` to start at `to`, or removes it
 * when `to` is null. Undoable, as Excel's is.
 */
export function moveBreak(store: SheetsStore, axis: BreakAxis, from: number, to: number | null) {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const breaks = sheet.pageBreaks ?? { rows: [], cols: [] };
  const kept = breaks[axis].filter((each) => each !== from);
  if (to !== null && to > 0 && !kept.includes(to)) kept.push(to);
  kept.sort((a, b) => a - b);
  const next = { ...breaks, [axis]: kept };
  if (sameBreaks(next[axis], breaks[axis]) && to === from) return;
  const label = to === null ? 'Remove Page Break' : 'Move Page Break';
  state.transact(label, (tx) =>
    tx.updateSheet(sheet.id, {
      pageBreaks: next.rows.length || next.cols.length ? next : undefined,
    }),
  );
}

const sameBreaks = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((each, index) => each === b[index]);
