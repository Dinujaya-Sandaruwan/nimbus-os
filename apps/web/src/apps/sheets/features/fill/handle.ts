import {
  MAX_COLS,
  MAX_ROWS,
  rangeContains,
  type CellRef,
  type RangeRef,
} from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { activeRangeOf, rangeSelection } from '../../shared/store/selection';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { autoFill, type FillWay } from './fill';

/** What letting go of the fill handle over a cell does. */
export type HandleDrag =
  | { kind: 'extend'; way: FillWay; count: number; range: RangeRef }
  | { kind: 'shrink'; range: RangeRef; cleared: RangeRef };

/**
 * Where dragging the fill handle of `source` to `to` takes it, as Excel
 * reads the drag: past the range it extends whichever way the pointer is
 * furthest out, back inside it clears the cells it leaves, and at its
 * corner it does nothing.
 */
export function handleDrag(source: RangeRef, to: CellRef): HandleDrag | null {
  const out = {
    down: to.row - source.bottom,
    up: source.top - to.row,
    right: to.col - source.right,
    left: source.left - to.col,
  };
  const vertical = Math.max(out.down, out.up);
  const across = Math.max(out.right, out.left);
  if (vertical > 0 || across > 0) {
    if (vertical >= across) {
      const way = out.down > 0 ? 'down' : 'up';
      const range = way === 'down' ? { ...source, bottom: to.row } : { ...source, top: to.row };
      return { kind: 'extend', way, count: vertical, range };
    }
    const way = out.right > 0 ? 'right' : 'left';
    const range = way === 'right' ? { ...source, right: to.col } : { ...source, left: to.col };
    return { kind: 'extend', way, count: across, range };
  }
  const upBy = source.bottom - to.row;
  const leftBy = source.right - to.col;
  if (upBy <= 0 && leftBy <= 0) return null;
  if (upBy >= leftBy)
    return {
      kind: 'shrink',
      range: { ...source, bottom: to.row },
      cleared: { ...source, top: to.row + 1 },
    };
  return {
    kind: 'shrink',
    range: { ...source, right: to.col },
    cleared: { ...source, left: to.col + 1 },
  };
}

const filled = (sheet: Sheet, row: number, col: number) => {
  const cell = getCell(sheet, row, col);
  return cell !== undefined && (cell.formula !== undefined || cell.value !== null);
};

/**
 * How far double-clicking the fill handle fills down: as far as the data
 * in the column beside the range goes (left, else right), stopping before
 * a cell below that already holds something. Undefined when there's
 * nothing beside to follow.
 */
export function doubleClickRow(sheet: Sheet, source: RangeRef): number | undefined {
  const beside = [source.left - 1, source.right + 1].find(
    (col) => col >= 0 && col < MAX_COLS && filled(sheet, source.bottom + 1, col),
  );
  if (beside === undefined) return undefined;
  let row = source.bottom;
  while (row + 1 < MAX_ROWS && filled(sheet, row + 1, beside)) {
    let blocked = false;
    for (let col = source.left; col <= source.right; col++)
      if (filled(sheet, row + 1, col)) blocked = true;
    if (blocked) break;
    row++;
  }
  return row > source.bottom ? row : undefined;
}

/**
 * Lets go of the fill handle over `to`: fills or clears in one undoable
 * step, and selects the cells the range now covers. With Ctrl held a
 * lone number counts up and anything else is copied, the reverse of
 * what AutoFill would do.
 */
export function dropHandle(store: SheetsStore, to: CellRef, ctrl = false): void {
  const state = store.getState();
  const source = activeRangeOf(state.selection);
  const drag = handleDrag(source, to);
  if (!drag) return;
  const sheet = activeSheetOf(state);
  if (drag.kind === 'shrink') {
    state.transact('Clear', (tx) => tx.clearContents(sheet.id, [drag.cleared]));
  } else {
    const single = source.top === source.bottom && source.left === source.right;
    const number = typeof getCell(sheet, source.top, source.left)?.value === 'number';
    const mode = !ctrl ? 'auto' : single && number ? 'series' : 'copy';
    state.transact('AutoFill', (tx) => autoFill(tx, sheet, source, drag.way, drag.count, mode));
  }
  const { active } = state.selection;
  const kept = rangeContains(drag.range, active.row, active.col) ? active : undefined;
  state.select(rangeSelection(drag.range, kept));
}

/** Double-clicking the fill handle: fills down alongside the data beside the range. */
export function fillDownBeside(store: SheetsStore): void {
  const state = store.getState();
  const source = activeRangeOf(state.selection);
  const row = doubleClickRow(activeSheetOf(state), source);
  if (row !== undefined) dropHandle(store, { row, col: source.right });
}
