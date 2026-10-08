import type { RangeRef } from '../model/address';
import { cellLock, lockIn, sheetForbids, type CellLock } from '../model/protection';
import { ALERT } from './alert';
import type { Sheets } from './store';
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
 * commands that make them, which ask `sheetForbids` first.
 */

/** Excel's words for a change a protected sheet refuses. */
export const PROTECTED_MESSAGE =
  "The cell or chart you're trying to change is on a protected sheet. To make a change, unprotect the sheet. You might be requested to enter a password.";

/** Thrown inside a transaction to refuse its change. */
export class Protected extends Error {
  constructor(readonly lock: CellLock) {
    super(PROTECTED_MESSAGE);
    this.name = 'Protected';
  }
}

const LOCKED: CellLock = { kind: 'locked' };

/** Sheet settings a protected sheet keeps, whatever it allows. */
const FIXED: readonly (keyof SheetPatch)[] = [
  'conditionalFormats',
  'validations',
  'tables',
  'outline',
];

/** A Tx that refuses, by throwing `Protected`, what the sheets it changes don't allow. */
export function guardingTx(inner: Tx): Tx {
  const sheet = (sheetId: number) => sheetOf(inner.workbook, sheetId);
  const refuse = (lock: CellLock | null) => {
    if (lock) throw new Protected(lock);
  };
  const cell = (sheetId: number, row: number, col: number) =>
    refuse(cellLock(sheet(sheetId), inner.workbook.styles, row, col));
  const cells = (sheetId: number, ranges: readonly RangeRef[]) =>
    refuse(lockIn(sheet(sheetId), inner.workbook.styles, ranges));
  /** Formats of locked cells, unless Format cells is allowed. */
  const format = (sheetId: number, ranges: readonly RangeRef[]) => {
    if (sheetForbids(sheet(sheetId), 'formatCells')) cells(sheetId, ranges);
  };
  const forbid = (sheetId: number, ...actions: Parameters<typeof sheetForbids>[1][]) => {
    if (actions.length > 0 && actions.every((action) => sheetForbids(sheet(sheetId), action)))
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
      if (sheet(sheetId).protection) throw new Protected(LOCKED);
      inner.setMerges(sheetId, merges);
    },
    updateSheet(sheetId, patch) {
      if (sheet(sheetId).protection) {
        if (FIXED.some((key) => key in patch)) throw new Protected(LOCKED);
        if ('autoFilter' in patch || 'filteredRows' in patch) forbid(sheetId, 'autoFilter');
        if ('sortState' in patch) forbid(sheetId, 'sort');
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

/** Says why a protected sheet refused a change: the app's way when it has one, else Excel's message. */
export function sayProtected(state: Sheets, lock: CellLock): void {
  if (state.onProtected) state.onProtected(lock);
  else state.openDialog(ALERT, PROTECTED_MESSAGE);
}
