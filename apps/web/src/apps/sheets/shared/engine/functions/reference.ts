import { columnName, MAX_COLS, MAX_ROWS, sheetPrefix, type A1Ref } from '../../model/address';
import { cellError, isCellError } from '../../model/values';
import { isValidName } from '../../model/workbook';
import type { Node } from '../ast';
import { RefValue, type Area, type Scalar, type Value } from '../calcValues';
import { toBool, toText } from '../coerce';
import { parseFormula } from '../parser';

import { integerArg, optionalIntegerArg, scalarArg } from './args';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** Functions that build references: OFFSET, INDIRECT, ADDRESS, TRIMRANGE and friends. */

const VALUE = cellError('#VALUE!');
const REF = cellError('#REF!');

/**
 * OFFSET: a reference `rows` down and `cols` across from `reference`,
 * `height` by `width` (by default the reference's size). As in Excel, a
 * negative height or width reaches up or left from the moved corner.
 */
function offset(args: readonly Arg[]): Value {
  const [refArg, rowsArg, colsArg, heightArg, widthArg] = args;
  const area = (refArg as RefValue).area;
  if (!area) return VALUE;
  const rows = integerArg(rowsArg);
  if (isCellError(rows)) return rows;
  const cols = integerArg(colsArg);
  if (isCellError(cols)) return cols;
  const height = optionalIntegerArg(heightArg, area.bottom - area.top + 1);
  if (isCellError(height)) return height;
  const width = optionalIntegerArg(widthArg, area.right - area.left + 1);
  if (isCellError(width)) return width;
  if (height === 0 || width === 0) return REF;
  const top = area.top + rows;
  const left = area.left + cols;
  const bottom = top + height + (height > 0 ? -1 : 1);
  const right = left + width + (width > 0 ? -1 : 1);
  const box = {
    sheetId: area.sheetId,
    top: Math.min(top, bottom),
    bottom: Math.max(top, bottom),
    left: Math.min(left, right),
    right: Math.max(left, right),
  };
  if (box.top < 0 || box.left < 0 || box.bottom >= MAX_ROWS || box.right >= MAX_COLS) return REF;
  return new RefValue([box]);
}

/** A reference as A1 text names it: cells, areas, whole rows or columns, names, sheet-qualified. */
function isA1Reference(node: Node): boolean {
  if (node.type === 'ref') return node.sheetEnd === undefined;
  if (node.type === 'name') return true;
  if (node.type === 'binary' && node.op === ':')
    return isA1Reference(node.left) && isA1Reference(node.right);
  return false;
}

const R1C1_PART = /^(?:R(\[-?\d+\]|\d+)?)?(?:C(\[-?\d+\]|\d+)?)?$/i;

/** An R1C1 row or column number, absolute (`R3`) or relative (`R[-1]`), as a 0-based index. */
function r1c1Index(text: string | undefined, here: number, max: number): number | undefined {
  if (text === undefined || text === '') return here;
  const index = text.startsWith('[') ? here + Number(text.slice(1, -1)) : Number(text) - 1;
  return index >= 0 && index < max ? index : undefined;
}

interface R1C1Part {
  row?: number;
  col?: number;
}

function r1c1Part(text: string, ctx: CallContext): R1C1Part | undefined {
  const m = R1C1_PART.exec(text);
  if (!m || text === '') return undefined;
  const hasRow = /^R/i.test(text);
  const hasCol = /C/i.test(text);
  const part: R1C1Part = {};
  if (hasRow) {
    part.row = r1c1Index(m[1], ctx.row, MAX_ROWS);
    if (part.row === undefined) return undefined;
  }
  if (hasCol) {
    part.col = r1c1Index(m[2], ctx.col, MAX_COLS);
    if (part.col === undefined) return undefined;
  }
  return part;
}

/** Reads R1C1 text (`R2C3`, `R[-1]C`, `R1C1:R2C2`, `R5`, `C[2]`) relative to the calling cell. */
function parseR1C1(text: string, ctx: CallContext): A1Ref | undefined {
  const pieces = text.split(':');
  if (pieces.length > 2) return undefined;
  const parts = pieces.map((piece) => r1c1Part(piece, ctx));
  const [a, b = a] = parts;
  if (!a || !b) return undefined;
  const ref = { topAbs: false, leftAbs: false, bottomAbs: false, rightAbs: false };
  const span = (x: number, y: number) => [Math.min(x, y), Math.max(x, y)] as const;
  if (a.row !== undefined && a.col !== undefined && b.row !== undefined && b.col !== undefined) {
    const [top, bottom] = span(a.row, b.row);
    const [left, right] = span(a.col, b.col);
    return { ...ref, kind: parts.length === 1 ? 'cell' : 'area', top, bottom, left, right };
  }
  if (a.col === undefined && b.col === undefined && a.row !== undefined && b.row !== undefined) {
    const [top, bottom] = span(a.row, b.row);
    return { ...ref, kind: 'rows', top, bottom, left: 0, right: MAX_COLS - 1 };
  }
  if (a.row === undefined && b.row === undefined && a.col !== undefined && b.col !== undefined) {
    const [left, right] = span(a.col, b.col);
    return { ...ref, kind: 'cols', top: 0, bottom: MAX_ROWS - 1, left, right };
  }
  return undefined;
}

/** R1C1 reference text, maybe sheet-qualified, or a defined name, as a syntax tree. */
function r1c1Node(text: string, ctx: CallContext): Node | undefined {
  const bang = text.lastIndexOf('!');
  let sheet: string | undefined;
  let body = text;
  if (bang >= 0) {
    sheet = text.slice(0, bang);
    body = text.slice(bang + 1);
    if (/^'.*'$/.test(sheet)) sheet = sheet.slice(1, -1).replace(/''/g, "'");
    else if (/['[\]:]/.test(sheet)) return undefined;
  }
  const ref = parseR1C1(body, ctx);
  if (ref) return { type: 'ref', ref, ...(sheet === undefined ? {} : { sheet }) };
  return isValidName(body)
    ? { type: 'name', name: body, ...(sheet === undefined ? {} : { sheet }) }
    : undefined;
}

/**
 * INDIRECT: the reference that text spells, in A1 or R1C1 style,
 * sheet-qualified or a defined name. Anything else is #REF!. Names are
 * looked up as the workbook sees them, never as LET variables.
 */
function indirect(args: readonly Arg[], ctx: CallContext): Value {
  const [textArg, a1Arg] = args;
  const text = toText(scalarArg(textArg));
  if (isCellError(text)) return text;
  const a1 = a1Arg === undefined ? true : toBool(a1Arg as Scalar);
  if (isCellError(a1)) return a1;
  const trimmed = text.trim();
  if (trimmed === '' || trimmed.startsWith('=')) return REF;
  let node: Node | undefined;
  if (a1) {
    const parsed = parseFormula(trimmed);
    node = parsed.ok && isA1Reference(parsed.ast) ? parsed.ast : undefined;
  } else node = r1c1Node(trimmed, ctx);
  if (!node) return REF;
  const value = ctx.evaluate(node, new Map());
  return value instanceof RefValue ? value : REF;
}

/** ADDRESS: a cell's address as text, in A1 or R1C1 style, with abs_num's `$` signs. */
function address(args: readonly Arg[]): Value {
  const [rowArg, colArg, absArg, a1Arg, sheetArg] = args;
  const row = integerArg(rowArg);
  if (isCellError(row)) return row;
  const col = integerArg(colArg);
  if (isCellError(col)) return col;
  const abs = optionalIntegerArg(absArg, 1);
  if (isCellError(abs)) return abs;
  const a1 = a1Arg === undefined || a1Arg === null ? true : toBool(a1Arg as Scalar);
  if (isCellError(a1)) return a1;
  if (abs < 1 || abs > 4) return VALUE;
  const rowAbs = abs === 1 || abs === 2;
  const colAbs = abs === 1 || abs === 3;
  let text: string;
  if (a1) {
    if (row < 1 || row > MAX_ROWS || col < 1 || col > MAX_COLS) return VALUE;
    text = `${colAbs ? '$' : ''}${columnName(col - 1)}${rowAbs ? '$' : ''}${String(row)}`;
  } else {
    // Relative R1C1 offsets may be negative, but must stay within the sheet's size.
    if ((rowAbs ? row < 1 : row <= -MAX_ROWS) || row > MAX_ROWS) return VALUE;
    if ((colAbs ? col < 1 : col <= -MAX_COLS) || col > MAX_COLS) return VALUE;
    const part = (letter: string, n: number, absolute: boolean) =>
      absolute ? `${letter}${String(n)}` : `${letter}[${String(n)}]`;
    text = part('R', row, rowAbs) + part('C', col, colAbs);
  }
  if (sheetArg === undefined || sheetArg === null) return text;
  const sheet = toText(sheetArg as Scalar);
  if (isCellError(sheet)) return sheet;
  return sheet === '' ? `!${text}` : sheetPrefix(sheet) + text;
}

/**
 * TRIMRANGE: a reference with its blank outer rows and columns removed:
 * 0 none, 1 leading, 2 trailing, 3 both (the default).
 */
function trimRange(args: readonly Arg[], ctx: CallContext): Value {
  const [refArg, rowsArg, colsArg] = args;
  const ref = refArg as RefValue;
  const area = ref.area;
  if (!area) return VALUE;
  const trimRows = optionalIntegerArg(rowsArg, 3);
  if (isCellError(trimRows)) return trimRows;
  const trimCols = optionalIntegerArg(colsArg, 3);
  if (isCellError(trimCols)) return trimCols;
  if (trimRows < 0 || trimRows > 3 || trimCols < 0 || trimCols > 3) return VALUE;
  let top = Infinity;
  let left = Infinity;
  let bottom = -1;
  let right = -1;
  ctx.forEachValue(ref, (value, row, col) => {
    if (value === '') return;
    top = Math.min(top, row);
    left = Math.min(left, col);
    bottom = Math.max(bottom, row);
    right = Math.max(right, col);
  });
  if (bottom < 0) return REF;
  const box: Area = { ...area };
  if (trimRows & 1) box.top = top;
  if (trimRows & 2) box.bottom = bottom;
  if (trimCols & 1) box.left = left;
  if (trimCols & 2) box.right = right;
  return new RefValue([box]);
}

/**
 * GETPIVOTDATA: the value of `data_field` in the PivotTable holding the
 * cell `pivot_table`, at the items the field and item pairs name. The host
 * finds the table; anything it can't find is #REF!, as is a field without
 * its item.
 */
function getPivotData(args: readonly Arg[], ctx: CallContext): Value {
  const [nameArg, tableArg, ...rest] = args;
  const name = scalarArg(nameArg);
  if (isCellError(name)) return name;
  const dataField = toText(name);
  if (isCellError(dataField)) return dataField;
  if (!(tableArg instanceof RefValue)) {
    const value = scalarArg(tableArg);
    return isCellError(value) ? value : REF;
  }
  const area = tableArg.areas[0];
  if (!area || rest.length % 2) return REF;
  const pairs: { field: string; item: Scalar }[] = [];
  for (let i = 0; i < rest.length; i += 2) {
    const field = scalarArg(rest[i]);
    if (isCellError(field)) return field;
    const item = scalarArg(rest[i + 1]);
    if (isCellError(item)) return item;
    const text = toText(field);
    if (isCellError(text)) return text;
    pairs.push({ field: text, item });
  }
  return (
    ctx.pivotData?.({ dataField, sheetId: area.sheetId, row: area.top, col: area.left, pairs }) ??
    REF
  );
}

registerFunctions([
  {
    name: 'OFFSET',
    minArgs: 3,
    maxArgs: 5,
    args: ['ref', 'value', 'value', 'value', 'value'],
    volatile: true,
    call: offset,
  },
  {
    name: 'INDIRECT',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    volatile: true,
    call: indirect,
  },
  {
    name: 'ADDRESS',
    minArgs: 2,
    maxArgs: 5,
    args: ['value', 'value', 'value', 'value', 'value'],
    call: address,
  },
  {
    name: 'TRIMRANGE',
    minArgs: 1,
    maxArgs: 3,
    args: ['ref', 'value', 'value'],
    call: trimRange,
  },
  {
    // The link itself is followed by the grid; the cell shows the friendly name.
    name: 'HYPERLINK',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([link, friendly]) => {
      if (friendly === undefined) return (link as Scalar) ?? 0;
      return (friendly as Scalar) ?? 0;
    },
  },
  {
    // Volatile: the table changes on refresh, which no reference shows.
    name: 'GETPIVOTDATA',
    minArgs: 2,
    maxArgs: 254,
    args: ['value', 'any', 'value', 'value'],
    repeat: 2,
    volatile: true,
    call: getPivotData,
  },
]);
