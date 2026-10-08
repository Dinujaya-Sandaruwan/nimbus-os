import type { Engine } from '../../shared/engine/engine';
import { evaluateText, valueText } from '../../shared/engine/evaluate';
import { parseFormula } from '../../shared/engine/parser';
import { rangeToA1, sheetPrefix, type RangeRef } from '../../shared/model/address';
import { getValue } from '../../shared/model/cells';
import type { Sheet } from '../../shared/model/sheet';
import { isCellError } from '../../shared/model/values';
import {
  isValidName,
  nameIn,
  sheetById,
  type DefinedName,
  type Workbook,
} from '../../shared/model/workbook';

/**
 * What the Defined Names commands work out: whether a name will do, the
 * names Create from Selection makes, and how Name Manager shows a name.
 */

/** Excel's message for a name it won't take. */
export const BAD_NAME =
  "The syntax of this name isn't correct.\n\nVerify that the name:\n- Starts with a letter or underscore\n- Doesn't include a space or character that isn't allowed\n- Doesn't conflict with an existing name in the workbook";
/** Excel's message for a name already defined in that scope. */
export const TAKEN_NAME = 'The name that you entered already exists. Enter a unique name.';

/**
 * Why `name` can't be defined in `scope`, or null when it can. `except`
 * is the name being edited, which may keep its own name.
 */
export function nameProblem(
  workbook: Workbook,
  name: string,
  scope: number | undefined,
  except?: DefinedName,
): string | null {
  if (!isValidName(name)) return BAD_NAME;
  const taken = nameIn(workbook, name, scope);
  return taken && taken !== except ? TAKEN_NAME : null;
}

/** Whether a Refers to formula reads: without its `=`, it must parse. */
export function refersToProblem(formula: string): string | null {
  const body = formula.replace(/^=/, '').trim();
  if (body === '') return 'Enter a formula, reference or value for the name to refer to.';
  return parseFormula(body).ok ? null : "There's a problem with this formula.";
}

/** Where Create from Selection takes names from. */
export interface NameSides {
  top: boolean;
  left: boolean;
  bottom: boolean;
  right: boolean;
}

/** A cell's text turned into a name, as Excel does: spaces and the like to `_`, `_` before a digit. */
export function cleanName(text: string): string | null {
  let name = text.trim().replace(/[^\w.\\?¡-￿]+/g, '_');
  if (name === '') return null;
  if (!/^[A-Za-z_\\¡-￿]/.test(name)) name = `_${name}`;
  if (!isValidName(name)) name = `${name}_`;
  return isValidName(name) ? name : null;
}

/** Excel's guess at the sides to take names from: those whose cells hold text when the rest don't. */
export function guessSides(sheet: Sheet, range: RangeRef): NameSides {
  const textAt = (row: number, col: number) => typeof getValue(sheet, row, col) === 'string';
  const top = range.bottom > range.top && textAt(range.top, range.right);
  const left =
    range.right > range.left &&
    textAt(range.bottom, range.left) &&
    !textAt(range.bottom, range.right);
  return { top: top || (!left && range.bottom > range.top), left, bottom: false, right: false };
}

/**
 * The names Create from Selection defines on `sheet` from `range`: each
 * row or column of the range named by the text at its side, referring to
 * the rest of it, absolute. The corner cells between two chosen sides
 * name nothing.
 */
export function namesFromSelection(sheet: Sheet, range: RangeRef, sides: NameSides): DefinedName[] {
  const top = range.top + (sides.top ? 1 : 0);
  const bottom = range.bottom - (sides.bottom ? 1 : 0);
  const left = range.left + (sides.left ? 1 : 0);
  const right = range.right - (sides.right ? 1 : 0);
  if (top > bottom || left > right) return [];
  const prefix = sheetPrefix(sheet.name);
  const names: DefinedName[] = [];
  const add = (labelRow: number, labelCol: number, area: RangeRef) => {
    const value = getValue(sheet, labelRow, labelCol);
    if (value === null || typeof value === 'object') return;
    const name = cleanName(String(value));
    if (!name || names.some((entry) => entry.name.toUpperCase() === name.toUpperCase())) return;
    names.push({ name, formula: prefix + rangeToA1(area, true) });
  };
  for (let col = left; col <= right; col++) {
    const column = { top, bottom, left: col, right: col };
    if (sides.top) add(range.top, col, column);
    if (sides.bottom) add(range.bottom, col, column);
  }
  for (let row = top; row <= bottom; row++) {
    const line = { top: row, bottom: row, left, right };
    if (sides.left) add(row, range.left, line);
    if (sides.right) add(row, range.right, line);
  }
  return names;
}

/** What Name Manager's Scope column says. */
export function scopeLabel(workbook: Workbook, scope: number | undefined): string {
  return scope === undefined ? 'Workbook' : (sheetById(workbook, scope)?.name ?? 'Workbook');
}

/** What Name Manager's Value column shows for a name: its value worked out where it's in scope. */
export function nameValue(engine: Engine, entry: DefinedName): string {
  const sheetId = entry.scope ?? engine.workbook.sheets[0]?.id ?? 1;
  const value = evaluateText(engine, entry.formula, { sheetId, row: 0, col: 0 });
  if (value === undefined) return '#NAME?';
  return valueText(engine, value);
}

/** Whether a name's value is an error, for Name Manager's Names with Errors filter. */
export function nameHasError(engine: Engine, entry: DefinedName): boolean {
  const sheetId = entry.scope ?? engine.workbook.sheets[0]?.id ?? 1;
  const value = evaluateText(engine, entry.formula, { sheetId, row: 0, col: 0 });
  return value === undefined || isCellError(value);
}
