import { parseFormula, type FormulaSyntaxError } from '../engine/parser';
import { translateFormula } from '../engine/translate';
import { formatKind } from '../format/formatCode';
import { formatValue } from '../format/numberFormat';
import { parseInput } from '../format/parseInput';
import { boundingRange, cellName, cellRange, forEachInRange, intersect } from '../model/address';
import { getCell, usedRange } from '../model/cells';
import type { Sheet } from '../model/sheet';
import { styleIdAt } from '../model/styleAt';
import { cellLock } from '../model/protection';
import { getStyle, type StyleTable } from '../model/styles';
import { dataTableAt, PART_OF_DATA_TABLE } from '../model/whatIf';
import { sheetById } from '../model/workbook';

import { ALERT } from './alert';
import type { EditMode, EditState } from './edit';
import { sayProtected } from './guard';
import { isWholeColumns, isWholeRows } from './selection';
import { activeSheetOf, type SheetsStore } from './store';

/**
 * A cell's edit, from first key to Enter: starting it, keeping its text,
 * and putting it in the cell (or every selected cell with Ctrl+Enter).
 * Shared by the cell editor and the formula bar, which edit the same text.
 */

/** Excel's 15 significant digits, without a trailing exponent where it can help it. */
function numberText(value: number): string {
  return String(Number(value.toPrecision(15)));
}

/** The text a cell holds for editing, as Excel shows it in the formula bar. */
export function editText(
  sheet: Sheet,
  styles: StyleTable,
  row: number,
  col: number,
  date1904 = false,
): string {
  const cell = getCell(sheet, row, col);
  if (!cell) return '';
  if (cell.formula !== undefined) return `=${cell.formula}`;
  if (cell.spillFrom) {
    const source = getCell(sheet, cell.spillFrom.row, cell.spillFrom.col);
    return source?.formula === undefined ? '' : `=${source.formula}`;
  }
  const { value } = cell;
  if (typeof value !== 'number') return formatValue(value, 'General').text;
  const code = getStyle(styles, styleIdAt(sheet, row, col)).numFmt;
  const kind = formatKind(code);
  const dateSystem = date1904 ? 1904 : 1900;
  if (kind === 'date' && value >= 0) {
    const whole = Number.isInteger(value);
    const format =
      value < 1 && !whole ? 'h:mm:ss AM/PM' : whole ? 'm/d/yyyy' : 'm/d/yyyy h:mm:ss AM/PM';
    return formatValue(value, format, { dateSystem }).text;
  }
  if (kind === 'number' && code.replace(/"[^"]*"|\\./g, '').includes('%'))
    return `${numberText(value * 100)}%`;
  return numberText(value);
}

export interface StartOptions {
  /** What the edit starts with; the cell's own text when absent. */
  text?: string;
  /** Enter when typing replaced the cell; Edit for F2 and a double-click. */
  mode?: EditMode;
  where?: EditState['where'];
  /** Where the caret starts; the end of the text when absent. */
  caret?: number;
}

/**
 * Starts editing the active cell. Returns false when it can't be: a locked
 * cell on a protected sheet says so instead, as Excel does at the first key.
 */
export function startEdit(store: SheetsStore, options: StartOptions = {}): boolean {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const { row, col } = state.selection.active;
  const lock = cellLock(sheet, state.engine.workbook.styles, row, col);
  if (lock) {
    sayProtected(state, lock);
    return false;
  }
  if (dataTableAt(sheet.dataTables, row, col)) {
    state.openDialog(ALERT, PART_OF_DATA_TABLE);
    return false;
  }
  const text =
    options.text ??
    editText(sheet, state.engine.workbook.styles, row, col, state.engine.workbook.date1904);
  const caret = Math.max(0, Math.min(text.length, options.caret ?? text.length));
  state.set({
    edit: {
      mode: options.mode ?? 'enter',
      sheetId: sheet.id,
      row,
      col,
      text,
      selStart: caret,
      selEnd: caret,
      where: options.where ?? 'cell',
      pointing: null,
    },
  });
  state.reveal(row, col);
  return true;
}

/** Changes what's being typed. Typing over a reference being pointed at ends pointing. */
export function updateEdit(store: SheetsStore, patch: Partial<EditState>): void {
  const { edit } = store.getState();
  if (!edit) return;
  const next = { ...edit, ...patch };
  if (patch.text !== undefined && patch.text !== edit.text && patch.pointing === undefined) {
    next.pointing = null;
    if (next.mode === 'point') next.mode = 'enter';
  }
  if (patch.text !== undefined && patch.text !== edit.text && patch.pick === undefined)
    delete next.pick;
  store.getState().set({ edit: next });
}

/** Leaves the cell as it was (Escape, or the formula bar's Cancel). */
export function cancelEdit(store: SheetsStore): void {
  const state = store.getState();
  if (!state.edit) return;
  const sheetId = state.edit.sheetId;
  state.set({ edit: null });
  if (state.activeSheet !== sheetId) state.setActiveSheet(sheetId);
}

export type CommitResult = { ok: true } | { ok: false; error: FormulaSyntaxError; text: string };

/** Closes the parentheses a formula left open, as Excel does on Enter. */
function closeParens(formula: string): string {
  let open = 0;
  let quoted = false;
  for (const char of formula) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '(') open++;
    else if (!quoted && char === ')') open--;
  }
  return open > 0 && !quoted ? formula + ')'.repeat(open) : formula;
}

/** What the edit's text would put in the cell, or the formula's problem. */
export function checkEdit(text: string): CommitResult & { formula?: string } {
  const input = parseInput(text);
  if (!('formula' in input)) return { ok: true };
  const body = input.formula.slice(1);
  const parsed = parseFormula(body);
  if (parsed.ok) return { ok: true, formula: input.formula };
  const closed = closeParens(body);
  if (closed !== body && parseFormula(closed).ok) return { ok: true, formula: `=${closed}` };
  // The parser's offsets count from the formula without its `=`.
  const shift = text.length - body.length;
  return {
    ok: false,
    text,
    error: { ...parsed.error, start: parsed.error.start + shift, end: parsed.error.end + shift },
  };
}

/** A few words of what was typed, for Undo's label. */
function typedLabel(text: string, row: number, col: number): string {
  const short = text.length > 20 ? `${text.slice(0, 19)}…` : text;
  return text === '' ? `Clear ${cellName(row, col)}` : `Typing '${short}' in ${cellName(row, col)}`;
}

export interface CommitOptions {
  /** Ctrl+Enter: put the entry in every selected cell, formulas adjusting as they go. */
  fill?: boolean;
}

/**
 * Puts the edit in its cell and ends it. A formula Excel couldn't read
 * stays in the editor and comes back as the problem to show.
 */
export function commitEdit(store: SheetsStore, options: CommitOptions = {}): CommitResult {
  const state = store.getState();
  const { edit } = state;
  if (!edit) return { ok: true };
  const checked = checkEdit(edit.text);
  if (!checked.ok) return checked;
  const text = checked.formula ?? edit.text;
  const { sheetId, row, col } = edit;
  state.set({ edit: null });
  if (state.activeSheet !== sheetId) state.setActiveSheet(sheetId);
  const sheet = sheetById(store.getState().engine.workbook, sheetId);
  const unchanged =
    !options.fill &&
    sheet !== undefined &&
    text ===
      editText(sheet, state.engine.workbook.styles, row, col, state.engine.workbook.date1904);
  if (unchanged && edit.mode !== 'enter') return { ok: true };

  state.transact(typedLabel(text, row, col), (tx) => {
    if (!options.fill) {
      tx.enter(sheetId, row, col, text);
    } else {
      const formula = text.startsWith('=');
      // Whole rows and columns fill only as far as the data goes, not a million cells.
      const used = sheet && usedRange(sheet);
      const reach = used ? boundingRange(used, cellRange(row, col)) : cellRange(row, col);
      for (const range of state.selection.ranges) {
        const whole = isWholeColumns(range) || isWholeRows(range);
        const area = whole ? intersect(range, reach) : range;
        if (!area) continue;
        forEachInRange(area, (r, c) => {
          tx.enter(sheetId, r, c, formula ? translateFormula(text, r - row, c - col) : text);
        });
      }
    }
    if (text.includes('\n') && !text.startsWith('='))
      tx.patchStyle(sheetId, [{ top: row, left: col, bottom: row, right: col }], { wrap: true });
  });
  if (!options.fill)
    for (const follow of store.getState().entryFollowers)
      follow(store, { sheetId, row, col, text });
  return { ok: true };
}
