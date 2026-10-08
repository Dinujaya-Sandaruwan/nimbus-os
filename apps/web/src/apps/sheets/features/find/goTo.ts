import { MAX_COLS, MAX_ROWS, rangeToA1, sheetPrefix } from '../../shared/model/address';
import { sheetById } from '../../shared/model/workbook';
import { goToTarget, resolveTarget } from '../../shared/store/goTo';
import { activeSheetOf, type SheetsStore } from '../../shared/store/store';

import { searchArea } from './find';
import { specialCells, type SpecialKind, type ValueKinds } from './special';

export const NO_CELLS = 'No cells were found.';
export const BAD_REFERENCE = "Reference isn't valid.";

/** The references Go To went to last, newest first, per workbook, as Excel lists them. */
const recent = new WeakMap<SheetsStore, string[]>();

export function recentReferences(store: SheetsStore): readonly string[] {
  return recent.get(store) ?? [];
}

/**
 * Go To's OK: goes to a reference or name and remembers where it was,
 * so Go To can list it and go back. False when the text is neither.
 */
export function goToText(store: SheetsStore, text: string): boolean {
  const state = store.getState();
  const before = activeSheetOf(state);
  const from = state.selection.ranges.map((range) => rangeToA1(range, true)).join(',');
  const target = resolveTarget(state.engine.workbook, state.activeSheet, text.trim());
  if (!target) return false;
  goToTarget(store, target);
  // Excel lists where you came from, so Go To can take you back.
  const list = [sheetPrefix(before.name) + from, ...recentReferences(store)];
  recent.set(store, [...new Set(list)].slice(0, 4));
  return true;
}

/**
 * Go To Special's OK: selects the cells of a kind in the selection (or
 * the sheet, when one cell is selected). False when there were none.
 */
export function goToSpecial(store: SheetsStore, kind: SpecialKind, values?: ValueKinds): boolean {
  const state = store.getState();
  const sheet = sheetById(state.engine.workbook, state.activeSheet);
  if (!sheet) return false;
  const area = searchArea(state) ?? [
    { top: 0, left: 0, bottom: MAX_ROWS - 1, right: MAX_COLS - 1 },
  ];
  const ranges = specialCells(sheet, kind, area, state.selection.active, values);
  const first = ranges[0];
  if (!first) return false;
  // The active cell stays where it was when it's still selected, as Excel keeps it.
  const { active } = state.selection;
  const index = ranges.findIndex(
    (range) =>
      active.row >= range.top &&
      active.row <= range.bottom &&
      active.col >= range.left &&
      active.col <= range.right,
  );
  const at = index >= 0 ? active : { row: first.top, col: first.left };
  state.select({ ranges, active: at, activeRange: Math.max(index, 0), anchor: at });
  return true;
}
