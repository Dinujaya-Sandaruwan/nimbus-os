import type { RangeRef } from '../model/address';
import {
  cellLock,
  lockIn,
  sheetForbids,
  type CellLock,
  type SheetPermissions,
} from '../model/protection';
import type { Sheet } from '../model/sheet';
import type { StyleTable } from '../model/styles';
import { ALERT } from './alert';
import type { Sheets } from './store';
import type { ShiftWay } from './shifting';
import type { SheetPatch, Tx } from './tx';
import { sheetOf } from './tx';

/**
 * Review > Protect Sheet, kept: a change a protected sheet doesn't allow
 * throws a `Protected` part-way through its transaction, which the store
 * takes back whole and says why, as Excel refuses the change outright.
 *
 * Locked cells keep their contents, and their formats unless Format cells
 * is allowed; columns and rows keep their sizes unless Format columns or
 * Format rows is; merges, tables, conditional formats and validation stay
 * as they are. Reshaping (inserting rows) and drawings are left to the
 * commands that make them, which ask `sheetForbids` (or `shiftLock`)
 * first and then make their change `permitted`.
 */

/** Excel's words for a change a protected sheet refuses. */
export const PROTECTED_MESSAGE =
  "The cell or chart you're trying to change is on a protected sheet. To make a change, unprotect the sheet. You might be requested to enter a password.";

/** The dialog asking for an Allow Edit Range's password, by the name DialogHost knows it by. */
export const UNLOCK_RANGE = 'unlockRange';

/** Thrown inside a transaction to refuse its change. */
export class Protected extends Error {
  constructor(readonly lock: CellLock) {
    super(PROTECTED_MESSAGE);
    this.name = 'Protected';
  }
}

const LOCKED: CellLock = { kind: 'locked' };

let permits = 0;

/**
 * Runs `change` with the guard standing aside, for a command that has
 * already asked what the sheet allows: an allowed Insert rows copies
 * formats and moves conditional formats along, which are part of it.
 */
export function permitted<T>(change: () => T): T {
  permits++;
  try {
    return change();
  } finally {
    permits--;
  }
}

/**
 * What keeps cells from being inserted or deleted on a protected sheet:
 * whole rows and columns go in when Insert rows or columns is allowed,
 * and out when Delete rows or columns is and none of their cells are
 * locked, as in Excel; cells shifted on their own never do.
 */
export function shiftLock(
  sheet: Sheet,
  styles: StyleTable,
  ranges: readonly RangeRef[],
  way: ShiftWay,
  insert: boolean,
): CellLock | null {
  if (!sheet.protection) return null;
  if (way !== 'rows' && way !== 'cols') return LOCKED;
  const rows = way === 'rows';
  const action = insert
    ? rows
      ? 'insertRows'
      : 'insertColumns'
    : rows
      ? 'deleteRows'
      : 'deleteColumns';
  if (sheetForbids(sheet, action)) return LOCKED;
  return insert ? null : lockIn(sheet, styles, ranges);
}

/** Sheet settings a protected sheet keeps, whatever it allows. */
const FIXED: readonly (keyof SheetPatch)[] = [
  'conditionalFormats',
  'validations',
  'tables',
  'outline',
  'dataTables',
];

/**
 * Refuses, inside a transaction, what a protected sheet doesn't allow and
 * the Tx can't see: charts added, moved or deleted without Edit objects.
 */
export function refuseUnless(sheet: Sheet, action: keyof SheetPermissions): void {
  if (permits === 0 && sheetForbids(sheet, action)) throw new Protected(LOCKED);
}

/** A Tx that refuses, by throwing `Protected`, what the sheets it changes don't allow. */
export function guardingTx(inner: Tx): Tx {
  const sheet = (sheetId: number) => sheetOf(inner.workbook, sheetId);
  const refuse = (lock: CellLock | null) => {
    if (lock) throw new Protected(lock);
  };
  const cell = (sheetId: number, row: number, col: number) =>
    permits === 0 && refuse(cellLock(sheet(sheetId), inner.workbook.styles, row, col));
  const cells = (sheetId: number, ranges: readonly RangeRef[]) =>
    permits === 0 && refuse(lockIn(sheet(sheetId), inner.workbook.styles, ranges));
  /** Formats of locked cells, unless Format cells is allowed. */
  const format = (sheetId: number, ranges: readonly RangeRef[]) => {
    if (sheetForbids(sheet(sheetId), 'formatCells')) cells(sheetId, ranges);
  };
  const forbid = (sheetId: number, ...actions: Parameters<typeof sheetForbids>[1][]) => {
    if (
      permits === 0 &&
      actions.length > 0 &&
      actions.every((action) => sheetForbids(sheet(sheetId), action))
    )
      throw new Protected(LOCKED);
  };

  return {
    get engine() {
      return inner.engine;
    },
    get workbook() {
      return inner.workbook;
    },
    setCell(sheetId, row, col, input) {
      cell(sheetId, row, col);
      inner.setCell(sheetId, row, col, input);
    },
    enter(sheetId, row, col, text) {
      cell(sheetId, row, col);
      inner.enter(sheetId, row, col, text);
    },
    clearContents(sheetId, ranges) {
      cells(sheetId, ranges);
      inner.clearContents(sheetId, ranges);
    },
    setStyleId(sheetId, row, col, id) {
      format(sheetId, [{ top: row, left: col, bottom: row, right: col }]);
      inner.setStyleId(sheetId, row, col, id);
    },
    setColStyle(sheetId, col, id) {
      forbid(sheetId, 'formatCells');
      inner.setColStyle(sheetId, col, id);
    },
    setRowStyle(sheetId, row, id) {
      forbid(sheetId, 'formatCells');
      inner.setRowStyle(sheetId, row, id);
    },
    patchStyle(sheetId, ranges, patch) {
      format(sheetId, ranges);
      inner.patchStyle(sheetId, ranges, patch);
    },
    setColWidth(sheetId, col, width) {
      forbid(sheetId, 'formatColumns');
      inner.setColWidth(sheetId, col, width);
    },
    setRowHeight(sheetId, row, height) {
      forbid(sheetId, 'formatRows');
      inner.setRowHeight(sheetId, row, height);
    },
    setHidden(sheetId, axis, indices, hidden) {
      // AutoFilter hides and shows rows too.
      if (axis === 'rows') forbid(sheetId, 'formatRows', 'autoFilter');
      else forbid(sheetId, 'formatColumns');
      inner.setHidden(sheetId, axis, indices, hidden);
    },
    setMerges(sheetId, merges) {
      if (permits === 0 && sheet(sheetId).protection) throw new Protected(LOCKED);
      inner.setMerges(sheetId, merges);
    },
    updateSheet(sheetId, patch) {
      if (permits === 0 && sheet(sheetId).protection) {
        if (FIXED.some((key) => key in patch)) throw new Protected(LOCKED);
        if ('autoFilter' in patch || 'filteredRows' in patch) forbid(sheetId, 'autoFilter');
        if ('sortState' in patch) forbid(sheetId, 'sort');
        if ('hyperlinks' in patch) forbid(sheetId, 'insertHyperlinks');
        if ('notes' in patch) forbid(sheetId, 'objects');
        if ('comments' in patch) forbid(sheetId, 'objects');
        if ('defaultColWidth' in patch) forbid(sheetId, 'formatColumns');
        if ('defaultRowHeight' in patch) forbid(sheetId, 'formatRows');
      }
      inner.updateSheet(sheetId, patch);
    },
    defineName: (definition) => inner.defineName(definition),
    deleteName: (name, scope) => inner.deleteName(name, scope),
    structure: (change) => inner.structure(change),
    touch: (sheetId, rows) => inner.touch(sheetId, rows),
    record: (step) => inner.record(step),
  };
}

/**
 * Says why a protected sheet refused a change: the app's way when it has
 * one, else Unlock Range asking for the password of the Allow Edit Range
 * the cell is in (by its title), else Excel's message.
 */
export function sayProtected(state: Sheets, lock: CellLock): void {
  if (state.onProtected) state.onProtected(lock);
  else if (lock.kind === 'range') state.openDialog(UNLOCK_RANGE, lock.range.name);
  else state.openDialog(ALERT, PROTECTED_MESSAGE);
}
