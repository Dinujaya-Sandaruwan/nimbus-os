import { isCellError } from '../model/values';

import { LambdaValue, RefValue, type Area, type Scalar, type Value } from './calcValues';
import type { CellAddress, Engine } from './engine';
import { numberToText } from './numberText';
import { parseFormula } from './parser';

/**
 * Parts of formulas worked out without entering them, and their values
 * spelled as Excel's dialogs show them: `"text"` quoted, arrays as
 * `{1,2;3,4}`.
 */

/** How many of a range's cells a value's text shows before `...`, as Excel cuts long arrays short. */
const MAX_SHOWN = 64;

/** How long a value's text may run before it ends in `...`. */
const MAX_TEXT = 255;

/**
 * Works out `text` (with or without `=`) as if it stood in cell `at`,
 * from the values as they stand; undefined when it is empty or isn't a
 * formula Excel could read.
 */
export function evaluateText(engine: Engine, text: string, at: CellAddress): Value | undefined {
  const body = text.startsWith('=') ? text.slice(1) : text;
  if (body.trim() === '') return undefined;
  const parsed = parseFormula(body);
  if (!parsed.ok) return undefined;
  return engine.evaluateNode(parsed.ast, at.sheetId, at.row, at.col);
}

/** One value as Excel writes it in a formula: numbers in General, text quoted, an empty cell 0. */
export function scalarText(value: Scalar): string {
  if (value === null) return '0';
  if (typeof value === 'number') return numberToText(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (isCellError(value)) return value.error;
  return `"${value.replace(/"/g, '""')}"`;
}

function cut(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}...` : text;
}

/** An area's values as an array constant, the first cells only for a big one. */
function areaText(engine: Engine, area: Area): string {
  const rows: string[] = [];
  let shown = 0;
  for (let row = area.top; row <= area.bottom && shown < MAX_SHOWN; row++) {
    const items: string[] = [];
    for (let col = area.left; col <= area.right && shown < MAX_SHOWN; col++, shown++)
      items.push(scalarText(engine.getValue(area.sheetId, row, col)));
    rows.push(items.join(','));
  }
  const cells = (area.bottom - area.top + 1) * (area.right - area.left + 1);
  return cut(`{${rows.join(';')}${cells > shown ? '...' : '}'}`);
}

/**
 * A value as Function Arguments and Evaluate Formula show it: a cell's
 * value for a one-cell reference, a range's values as an array.
 */
export function valueText(engine: Engine, value: Value): string {
  if (value instanceof LambdaValue) return '#CALC!';
  if (value instanceof RefValue) {
    const area = value.areas[0];
    if (!area) return '#REF!';
    if (value.isCell) return scalarText(engine.getValue(area.sheetId, area.top, area.left));
    return areaText(engine, area);
  }
  if (value !== null && typeof value === 'object' && !isCellError(value)) {
    if (value.rows === 1 && value.cols === 1) return scalarText(value.get(0, 0));
    const rows: string[] = [];
    for (let row = 0; row < value.rows && row * value.cols < MAX_SHOWN; row++) {
      const items: string[] = [];
      for (let col = 0; col < value.cols; col++) items.push(scalarText(value.get(row, col)));
      rows.push(items.join(','));
    }
    const more = value.rows * value.cols > MAX_SHOWN;
    return cut(`{${rows.join(';')}${more ? '...' : '}'}`);
  }
  return cut(scalarText(value));
}
