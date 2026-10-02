import { tokenize } from '../engine/lexer';
import {
  boundingRange,
  cellRange,
  formatA1,
  rangeToA1,
  sheetPrefix,
  type A1Ref,
  type CellRef,
  type RangeRef,
} from '../model/address';

import type { EditState } from './edit';
import { updateEdit } from './editing';
import { navigationFrom, type NavKeys } from './navigate';
import { cellSelection, type Selection } from './selection';
import { activeSheetOf, type SheetsStore } from './store';

/**
 * Point mode: while a formula is typed, a click, a drag or an arrow key
 * puts a reference to the cells in the text, where the caret is, and
 * moving again replaces it. F4 cycles a reference through `$A$1`, `A$1`,
 * `$A1` and `A1`.
 */

const ARROWS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
/** What a reference may follow: the `=`, an operator, a parenthesis or a separator. */
const OPENS = /[=(,;+\-*/^&<>:{]\s*$/;
/** What may come after it: nothing, or something that isn't part of a name or number. */
const CLOSES = /^\s*($|[),;+\-*/^&<>=:}%])/;

/** Where a reference would go in the edit's text, or null when the caret isn't somewhere one can. */
export function pointSpot(edit: EditState): { start: number; end: number } | null {
  if (!edit.text.startsWith('=')) return null;
  const { pointing, selStart, selEnd } = edit;
  if (pointing?.end === selStart && selEnd === selStart)
    return { start: pointing.start, end: pointing.end };
  if (selStart !== selEnd) return null;
  const before = edit.text.slice(0, selStart);
  if ((before.match(/"/g)?.length ?? 0) % 2 === 1) return null;
  return OPENS.test(before) && CLOSES.test(edit.text.slice(selStart))
    ? { start: selStart, end: selStart }
    : null;
}

/**
 * Puts a reference to `range` on the sheet showing in the formula, in
 * place of the one last pointed at. With `add`, a comma first, so a
 * Ctrl+click adds another argument. Returns false when the caret isn't
 * where a reference can go.
 */
export function pointAt(
  store: SheetsStore,
  range: RangeRef,
  anchor: CellRef,
  options: { add?: boolean } = {},
): boolean {
  const state = store.getState();
  const { edit } = state;
  if (!edit) return false;
  let spot = pointSpot(edit);
  if (!spot) return false;
  let { text } = edit;
  if (options.add && edit.pointing?.start === spot.start) {
    text = `${text.slice(0, spot.end)},${text.slice(spot.end)}`;
    spot = { start: spot.end + 1, end: spot.end + 1 };
  }
  const sheet = activeSheetOf(state);
  const ref = (sheet.id === edit.sheetId ? '' : sheetPrefix(sheet.name)) + rangeToA1(range);
  const end = spot.start + ref.length;
  updateEdit(store, {
    text: text.slice(0, spot.start) + ref + text.slice(spot.end),
    selStart: end,
    selEnd: end,
    mode: 'point',
    pointing: { start: spot.start, end, sheetId: sheet.id, anchor, range },
  });
  return true;
}

/** Points from the cell pressed to the cell dragged to. */
export function pointTo(store: SheetsStore, cell: CellRef): void {
  const pointing = store.getState().edit?.pointing;
  if (!pointing) return;
  const range = boundingRange(
    cellRange(pointing.anchor.row, pointing.anchor.col),
    cellRange(cell.row, cell.col),
  );
  pointAt(store, range, pointing.anchor);
}

/**
 * An arrow key in Enter or Point mode, where a reference can go: moves
 * (or with Shift grows) the reference, from the edited cell the first
 * time. Returns whether it did.
 */
export function pointByKey(store: SheetsStore, keys: NavKeys): boolean {
  const state = store.getState();
  const { edit } = state;
  if (!edit || edit.mode === 'edit' || keys.altKey || !ARROWS.has(keys.key) || !pointSpot(edit))
    return false;
  const { pointing } = edit;
  const from: Selection =
    pointing?.sheetId === state.activeSheet
      ? {
          ranges: [pointing.range],
          active: pointing.anchor,
          activeRange: 0,
          anchor: pointing.anchor,
        }
      : cellSelection(state.selection.active.row, state.selection.active.col);
  const result = navigationFrom(store, from, keys);
  if (!result) return false;
  const range = result.selection.ranges[result.selection.activeRange];
  if (!range) return false;
  pointAt(store, range, result.selection.active);
  store.getState().reveal(result.reveal.row, result.reveal.col);
  return true;
}

/** The next of Excel's four `$` arrangements: both, row only, column only, neither. */
function nextAbsolute(ref: A1Ref): A1Ref {
  let rowAbs: boolean;
  let colAbs: boolean;
  if (ref.kind === 'cols') [rowAbs, colAbs] = [false, !ref.leftAbs];
  else if (ref.kind === 'rows') [rowAbs, colAbs] = [!ref.topAbs, false];
  else if (ref.topAbs && ref.leftAbs) [rowAbs, colAbs] = [true, false];
  else if (ref.topAbs) [rowAbs, colAbs] = [false, true];
  else if (ref.leftAbs) [rowAbs, colAbs] = [false, false];
  else [rowAbs, colAbs] = [true, true];
  return { ...ref, topAbs: rowAbs, bottomAbs: rowAbs, leftAbs: colAbs, rightAbs: colAbs };
}

/**
 * The text with the reference at `caret` cycled to its next `$`
 * arrangement, and where the reference now sits; null when the caret
 * isn't in or next to one.
 */
export function cycleReference(
  text: string,
  caret: number,
): { text: string; start: number; end: number } | null {
  const tokens = tokenize(text);
  const token =
    tokens.find((t) => t.kind === 'ref' && t.start < caret && caret <= t.end) ??
    tokens.find((t) => t.kind === 'ref' && t.start === caret);
  if (token?.kind !== 'ref' || !token.ref) return null;
  const written = text.slice(token.start, token.end);
  const prefix = written.slice(0, written.lastIndexOf('!') + 1);
  const ref = prefix + formatA1(nextAbsolute(token.ref));
  return {
    text: text.slice(0, token.start) + ref + text.slice(token.end),
    start: token.start,
    end: token.start + ref.length,
  };
}

/** F4 while editing: cycles the reference at the caret. Returns whether there was one. */
export function toggleAbsolute(store: SheetsStore): boolean {
  const { edit } = store.getState();
  if (!edit?.text.startsWith('=')) return false;
  const cycled = cycleReference(edit.text, edit.selStart);
  if (!cycled) return false;
  const pointing =
    edit.pointing?.start === cycled.start ? { ...edit.pointing, end: cycled.end } : null;
  updateEdit(store, {
    text: cycled.text,
    selStart: cycled.end,
    selEnd: cycled.end,
    pointing,
    mode: !pointing && edit.mode === 'point' ? 'enter' : edit.mode,
  });
  return true;
}
