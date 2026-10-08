import type { CellAddress } from '../../shared/engine/engine';
import { formatValue } from '../../shared/format/numberFormat';
import { cellName, parseSheetA1, rangeToA1, sheetPrefix } from '../../shared/model/address';
import { cellLock } from '../../shared/model/protection';
import { styleIdAt } from '../../shared/model/styleAt';
import { getStyle } from '../../shared/model/styles';
import { sayProtected } from '../../shared/store/guard';
import { type SheetsState, type SheetsStore } from '../../shared/store/store';
import { sheetOf, touchChanges } from '../../shared/store/tx';

import { checkGoalSeek, GoalSeek, type GoalSeekRequest } from './goalSeek';
import { engineHost } from './host';

export const GOAL_SEEK = 'goalSeek';

/** Excel's refusals of Goal Seek's boxes. */
export const SINGLE_CELL = 'Reference must be to a single cell.';
export const INVALID_VALUE = 'Invalid value.';
export const ACTIVE_SHEET = 'Cell must be on the active sheet.';

/**
 * A reference box's text as one cell of the sheet `sheetId`: `B3`, `$B$3`,
 * `=Sheet1!$B$3`. Otherwise Excel's reason it isn't one.
 */
export function readCell(
  state: Pick<SheetsState, 'engine'>,
  sheetId: number,
  text: string,
): CellAddress | string {
  const parsed = parseSheetA1(text.trim().replace(/^=/, ''));
  if (!parsed || parsed.sheetEnd !== undefined || parsed.ref.kind !== 'cell') return SINGLE_CELL;
  const sheet = sheetOf(state.engine.workbook, sheetId);
  if (parsed.sheet !== undefined && parsed.sheet.toUpperCase() !== sheet.name.toUpperCase())
    return ACTIVE_SHEET;
  return { sheetId, row: parsed.ref.top, col: parsed.ref.left };
}

/** A box's text as a number, or undefined; Excel takes what a cell would. */
export function readNumber(text: string): number | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * How a reference box writes the cells selected: `$B$3`, with the sheet's
 * name only when it isn't `sheetId`'s.
 */
export function cellRefOf(state: SheetsState, sheetId: number): string {
  const { row, col } = state.selection.active;
  const range = state.selection.ranges[0] ?? { top: row, left: col, bottom: row, right: col };
  const sheet = sheetOf(state.engine.workbook, state.activeSheet);
  return (state.activeSheet === sheetId ? '' : sheetPrefix(sheet.name)) + rangeToA1(range, true);
}

/** The active cell as Goal Seek's Set cell starts: `$B$3`. */
export function activeCellRef(state: SheetsState): string {
  const { row, col } = state.selection.active;
  return rangeToA1({ top: row, left: col, bottom: row, right: col }, true);
}

/** A cell's value as the sheet shows it, for the status dialog. */
export function shownValue(state: SheetsState, cell: CellAddress): string {
  const { workbook } = state.engine;
  const sheet = sheetOf(workbook, cell.sheetId);
  const { numFmt } = getStyle(workbook.styles, styleIdAt(sheet, cell.row, cell.col));
  const value = state.engine.getValue(cell.sheetId, cell.row, cell.col);
  return formatValue(value, numFmt, { dateSystem: workbook.date1904 ? 1904 : 1900 }).text;
}

/**
 * Starts a Goal Seek on the store's workbook, or says why it can't: a
 * refusal of Excel's, or (having told the user) the changing cell being
 * locked. Trials go straight into the engine and redraw the sheet; none is
 * undoable until `keepGoalSeek`.
 */
export function startGoalSeek(store: SheetsStore, request: GoalSeekRequest): GoalSeek | string {
  const state = store.getState();
  const redraw = (changes: Parameters<typeof touchChanges>[1]) => {
    touchChanges(store.getState().revisions, changes);
    const now = store.getState();
    now.set({ revision: now.revision + 1 });
  };
  const host = engineHost(state.engine, redraw);
  const refusal = checkGoalSeek(host, request);
  if (refusal) return refusal;
  const { sheetId, row, col } = request.changingCell;
  const lock = cellLock(
    sheetOf(state.engine.workbook, sheetId),
    state.engine.workbook.styles,
    row,
    col,
  );
  if (lock) {
    sayProtected(state, lock);
    return '';
  }
  return new GoalSeek(host, request);
}

/**
 * OK: the changing cell keeps the value found, as one step Undo takes
 * back. The trials put it there outside undo, so the original goes back
 * first.
 */
export function keepGoalSeek(store: SheetsStore, seek: GoalSeek): void {
  const { sheetId, row, col } = seek.request.changingCell;
  const engine = store.getState().engine;
  const found = engine.getValue(sheetId, row, col);
  seek.cancel();
  if (found === seek.original) return;
  store.getState().transact('Goal Seek', (tx) => tx.setCell(sheetId, row, col, found));
}

/** The cell's name for the status dialog: B3. */
export const nameOf = (cell: CellAddress) => cellName(cell.row, cell.col);
