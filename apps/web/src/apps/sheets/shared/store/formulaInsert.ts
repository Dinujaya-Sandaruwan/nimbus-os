import { tokenize } from '../engine/lexer';
import type { Workbook } from '../model/workbook';

import { startEdit, updateEdit } from './editing';
import { argumentAt } from './formulaHelp';
import type { SheetsStore } from './store';

/**
 * Putting functions and names into the formula being typed, as Insert
 * Function, the Function Library menus, Use in Formula and Paste Name do,
 * and finding the function call Function Arguments works on.
 */

/** The name DialogHost knows Insert Function (Shift+F3) by. */
export const INSERT_FUNCTION = 'insertFunction';
/** Function Arguments; its target is where the call's name starts in the edit's text. */
export const FUNCTION_ARGUMENTS = 'functionArguments';
/** Paste Name (F3). */
export const PASTE_NAME = 'pasteName';

/** A function call in a formula's text, with where each of its arguments is. */
export interface CallSpan {
  name: string;
  /** Where the name starts. */
  start: number;
  /** Just after the `(`. */
  open: number;
  /** Where the `)` is, or the text's end when it isn't typed yet. */
  close: number;
  /** Whether the `)` is there. */
  closed: boolean;
  args: { start: number; end: number }[];
}

/** The call whose name starts at `start` in `text`, or null when there's none there. */
export function callAt(text: string, start: number): CallSpan | null {
  const tokens = tokenize(text);
  const index = tokens.findIndex((token) => token.kind === 'func' && token.start === start);
  const head = tokens[index];
  if (head?.kind !== 'func') return null;
  const args: { start: number; end: number }[] = [];
  let from = head.end;
  let depth = 0;
  for (const token of tokens.slice(index + 1)) {
    if (token.kind === 'func' || token.kind === '(' || token.kind === '{') depth++;
    else if (token.kind === ')' || token.kind === '}') {
      if (depth === 0) {
        if (token.kind === '}') continue;
        args.push({ start: from, end: token.start });
        return { name: head.name, start, open: head.end, close: token.start, closed: true, args };
      }
      depth--;
    } else if (token.kind === ',' && depth === 0) {
      args.push({ start: from, end: token.start });
      from = token.end;
    }
  }
  args.push({ start: from, end: text.length });
  return { name: head.name, start, open: head.end, close: text.length, closed: false, args };
}

/** Where the name of the innermost call the caret is in starts, or null when it's in none. */
export function callStartAt(text: string, caret: number): number | null {
  if (!argumentAt(text, caret)) return null;
  let found: number | null = null;
  for (const token of tokenize(text)) {
    if (token.start >= caret) break;
    if (token.kind !== 'func') continue;
    const call = callAt(text, token.start);
    if (call && caret >= call.open && (caret <= call.close || !call.closed)) found = token.start;
  }
  return found;
}

/** The text of a call's arguments, as typed. */
export function callArgs(text: string, call: CallSpan): string[] {
  const args = call.args.map(({ start, end }) => text.slice(start, end));
  return args.length === 1 && args[0] === '' ? [] : args;
}

/**
 * Puts `insert` in the formula being typed, in place of what's selected,
 * with the caret `caretBack` characters before its end. With no cell
 * being edited, starts a formula in the active cell: `=` and `insert`.
 */
export function insertInFormula(store: SheetsStore, insert: string, caretBack = 0): void {
  let { edit } = store.getState();
  if (!edit) {
    startEdit(store, { text: '=' });
    edit = store.getState().edit;
    if (!edit) return;
  } else if (edit.text === '') {
    updateEdit(store, { text: '=', selStart: 1, selEnd: 1 });
    edit = store.getState().edit;
    if (!edit) return;
  }
  const text = edit.text.slice(0, edit.selStart) + insert + edit.text.slice(edit.selEnd);
  const caret = edit.selStart + insert.length - caretBack;
  updateEdit(store, { text, selStart: caret, selEnd: caret, pick: null });
}

/**
 * Puts a call to `name` in the formula being typed and opens Function
 * Arguments on it, as picking a function from Insert Function or the
 * Function Library does.
 */
export function insertFunctionCall(store: SheetsStore, name: string): void {
  insertInFormula(store, `${name}()`, 1);
  const edit = store.getState().edit;
  if (!edit) return;
  const start = edit.selStart - name.length - 1;
  store.getState().openDialog(FUNCTION_ARGUMENTS, String(start));
}

/**
 * The fx button and Shift+F3: Function Arguments on the call the caret is
 * in, else Insert Function. Not editing, it starts on the active cell's
 * formula, or a new one, typed in the cell or, from the fx button, the bar.
 */
export function openInsertFunction(store: SheetsStore, where: 'cell' | 'bar' = 'cell'): void {
  let { edit } = store.getState();
  const started = !edit;
  if (!edit) {
    startEdit(store, { where });
    edit = store.getState().edit;
    if (!edit) return;
    if (!edit.text.startsWith('=')) {
      updateEdit(store, { text: '=', selStart: 1, selEnd: 1 });
      edit = store.getState().edit;
      if (!edit) return;
    }
  }
  const start = edit.text.startsWith('=') ? callStartAt(edit.text, edit.selStart) : null;
  // A formula not being edited yet opens on its first function, as Excel does.
  const first = started
    ? tokenize(edit.text).find((token) => token.kind === 'func')?.start
    : undefined;
  const whole = start ?? first ?? null;
  if (whole !== null && callAt(edit.text, whole))
    store.getState().openDialog(FUNCTION_ARGUMENTS, String(whole));
  else store.getState().openDialog(INSERT_FUNCTION);
}

/** The names Paste Name and Use in Formula offer on a sheet: the workbook's and its own, by name. */
export function pastableNames(workbook: Workbook, sheetId: number): string[] {
  const names = workbook.names.filter(
    (entry) => !entry.hidden && (entry.scope === undefined || entry.scope === sheetId),
  );
  // A sheet's own name hides the workbook's of the same name.
  const shown = names.filter(
    (entry) =>
      entry.scope !== undefined ||
      !names.some(
        (other) =>
          other.scope !== undefined && other.name.toUpperCase() === entry.name.toUpperCase(),
      ),
  );
  return shown.map((entry) => entry.name).sort((a, b) => a.localeCompare(b));
}
