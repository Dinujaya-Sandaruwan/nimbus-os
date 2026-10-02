import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Area, type Lazy, type Scalar, type Value } from '../calcValues';
import { toBool } from '../coerce';

import { integerArg, numberArg, optionalIntegerArg } from './args';
import {
  binaryIndex,
  exactIndex,
  lineOf,
  searchMatrix,
  vectorOf,
  type LookupVector,
  type SearchMatrix,
} from './lookupMatch';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** Lookup & Reference functions. */

const VALUE = cellError('#VALUE!');
const REF = cellError('#REF!');
const NA = cellError('#N/A');

/** A table argument as a SearchMatrix; an error argument is the result. */
function tableOf(arg: Arg | undefined, ctx: CallContext): SearchMatrix | CellError {
  const value = (arg ?? null) as Value;
  return isCellError(value) ? value : searchMatrix(value, ctx);
}

/** Where a lookup value sits in a vector: exactly (with wildcards) or by binary search. */
function findIn(vector: LookupVector, target: Scalar, exact: boolean): number {
  if (target === null) return -1;
  return exact ? exactIndex(vector, target, true) : binaryIndex(vector, target);
}

/** VLOOKUP and HLOOKUP: find in the table's first column (or row) and read across (or down). */
function tableLookup(args: readonly Arg[], ctx: CallContext, byRow: boolean): Value {
  const [target, tableArg, indexArg, rangeArg] = args;
  const table = tableOf(tableArg, ctx);
  if (isCellError(table)) return table;
  const index = integerArg(indexArg);
  if (isCellError(index)) return index;
  const approximate = rangeArg === undefined ? true : toBool(rangeArg as Scalar);
  if (isCellError(approximate)) return approximate;
  if (index < 1) return VALUE;
  if (index > (byRow ? table.rows : table.cols)) return REF;
  const at = findIn(lineOf(table, byRow, 0), target as Scalar, !approximate);
  if (at < 0) return NA;
  return byRow ? table.get(index - 1, at) : table.get(at, index - 1);
}

/** MATCH: the position of a value in a row or column; match_type 1, 0 or -1. */
function match(args: readonly Arg[], ctx: CallContext): Value {
  const [target, arrayArg, typeArg] = args;
  const array = tableOf(arrayArg, ctx);
  if (isCellError(array)) return array;
  const type = typeArg === undefined ? 1 : numberArg(typeArg);
  if (isCellError(type)) return type;
  const vector = vectorOf(array);
  if (!vector || target === null) return NA;
  const at =
    type === 0
      ? exactIndex(vector, target as Scalar, true)
      : binaryIndex(vector, target as Scalar, type < 0);
  return at < 0 ? NA : at + 1;
}

/**
 * Position `index` along a result vector. A reference may be read past its
 * end, as Excel's LOOKUP does, along its longer side.
 */
function resultAt(result: Value, ctx: CallContext, index: number): Scalar {
  if (result instanceof RefValue) {
    const area = result.area;
    if (!area) return VALUE;
    const across = area.top === area.bottom && area.right > area.left;
    const row = across ? area.top : area.top + index;
    const col = across ? area.left + index : area.left;
    return ctx.cellValue(area.sheetId, row, col);
  }
  if (isCellError(result)) return result;
  const matrix = ctx.matrix(result);
  if (isCellError(matrix)) return matrix;
  const across = matrix.rows === 1;
  if (index >= (across ? matrix.cols : matrix.rows)) return NA;
  return across ? matrix.get(0, index) : matrix.get(index, 0);
}

/**
 * LOOKUP: the vector form searches a row or column and reads the same
 * position of the result vector; the array form searches the first row of
 * a wide array (or first column of a tall one) and reads the last.
 */
function lookup(args: readonly Arg[], ctx: CallContext): Value {
  const [targetArg, arrayArg, resultArg] = args;
  const target = targetArg as Scalar;
  const array = tableOf(arrayArg, ctx);
  if (isCellError(array)) return array;
  if (target === null) return NA;
  const wide = array.cols > array.rows;
  if (resultArg !== undefined) {
    const vector = vectorOf(array) ?? lineOf(array, wide, 0);
    const at = binaryIndex(vector, target);
    return at < 0 ? NA : resultAt(resultArg as Value, ctx, at);
  }
  const at = binaryIndex(lineOf(array, wide, 0), target);
  if (at < 0) return NA;
  return wide ? array.get(array.rows - 1, at) : array.get(at, array.cols - 1);
}

/** The rows (or columns) of a reference or array; #REF! for several areas. */
function extent(arg: Arg | undefined, ctx: CallContext, rows: boolean): Value {
  const value = (arg ?? null) as Value;
  if (isCellError(value)) return value;
  if (value instanceof RefValue) {
    const area = value.area;
    if (!area) return REF;
    return rows ? area.bottom - area.top + 1 : area.right - area.left + 1;
  }
  const matrix = ctx.matrix(value);
  if (isCellError(matrix)) return matrix;
  return rows ? matrix.rows : matrix.cols;
}

/** The area ROW and COLUMN look at: the argument's, or the formula's own cell. */
function areaOf(args: readonly Arg[], ctx: CallContext): Area | undefined {
  const [ref] = args;
  if (ref === undefined || ref === null)
    return { sheetId: ctx.sheetId, top: ctx.row, left: ctx.col, bottom: ctx.row, right: ctx.col };
  return (ref as RefValue).area;
}

/**
 * INDEX: the cell at a row and column of a range (a reference, so
 * `A1:INDEX(...)` works) or the element of an array. Row or column 0 means
 * the whole column or row; a one-row range takes its row argument as the
 * column.
 */
function index(args: readonly Arg[], ctx: CallContext): Value {
  const [source, rowArg, colArg, areaArg] = args;
  let row = optionalIntegerArg(rowArg, 0);
  if (isCellError(row)) return row;
  let col = optionalIntegerArg(colArg, 0);
  if (isCellError(col)) return col;
  const areaNum = optionalIntegerArg(areaArg, 1);
  if (isCellError(areaNum)) return areaNum;
  if (row < 0 || col < 0 || areaNum < 1) return VALUE;

  if (source instanceof RefValue) {
    const area = source.areas[areaNum - 1];
    if (!area) return REF;
    const rows = area.bottom - area.top + 1;
    const cols = area.right - area.left + 1;
    if (colArg === undefined && rows === 1 && cols > 1) [row, col] = [1, row];
    if (row > rows || col > cols) return REF;
    return new RefValue([
      {
        sheetId: area.sheetId,
        top: row === 0 ? area.top : area.top + row - 1,
        bottom: row === 0 ? area.bottom : area.top + row - 1,
        left: col === 0 ? area.left : area.left + col - 1,
        right: col === 0 ? area.right : area.left + col - 1,
      },
    ]);
  }
  const matrix = ctx.matrix((source ?? null) as Value);
  if (isCellError(matrix)) return matrix;
  if (areaNum !== 1) return REF;
  if (colArg === undefined && matrix.rows === 1) [row, col] = [1, row];
  if (row > matrix.rows || col > matrix.cols) return REF;
  if (row > 0 && col > 0) return matrix.get(row - 1, col - 1);
  if (row > 0) return ArrayValue.build(1, matrix.cols, (_r, c) => matrix.get(row - 1, c));
  if (col > 0) return ArrayValue.build(matrix.rows, 1, (r) => matrix.get(r, col - 1));
  return ArrayValue.from(matrix);
}

registerFunctions([
  {
    name: 'ROW',
    minArgs: 0,
    maxArgs: 1,
    args: ['ref'],
    call: (args, ctx) => {
      const area = areaOf(args, ctx);
      if (!area) return VALUE;
      const { top, bottom } = area;
      return top === bottom ? top + 1 : ArrayValue.build(bottom - top + 1, 1, (r) => top + r + 1);
    },
  },
  {
    name: 'COLUMN',
    minArgs: 0,
    maxArgs: 1,
    args: ['ref'],
    call: (args, ctx) => {
      const area = areaOf(args, ctx);
      if (!area) return VALUE;
      const { left, right } = area;
      return left === right
        ? left + 1
        : ArrayValue.build(1, right - left + 1, (_r, c) => left + c + 1);
    },
  },
  {
    name: 'INDEX',
    minArgs: 2,
    maxArgs: 4,
    args: ['any', 'value', 'value', 'value'],
    call: index,
  },
  {
    name: 'VLOOKUP',
    minArgs: 3,
    maxArgs: 4,
    args: ['value', 'any', 'value', 'value'],
    call: (args, ctx) => tableLookup(args, ctx, false),
  },
  {
    name: 'HLOOKUP',
    minArgs: 3,
    maxArgs: 4,
    args: ['value', 'any', 'value', 'value'],
    call: (args, ctx) => tableLookup(args, ctx, true),
  },
  {
    name: 'MATCH',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'any', 'value'],
    call: match,
  },
  {
    name: 'LOOKUP',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'any', 'any'],
    call: lookup,
  },
  {
    name: 'CHOOSE',
    minArgs: 2,
    maxArgs: 255,
    args: ['value', 'lazy'],
    call: (args) => {
      const choice = integerArg(args[0]);
      if (isCellError(choice)) return choice;
      const picked = args[choice] as Lazy | undefined;
      return choice < 1 || !picked ? VALUE : picked.value();
    },
  },
  {
    name: 'ROWS',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([value], ctx) => extent(value, ctx, true),
  },
  {
    name: 'COLUMNS',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([value], ctx) => extent(value, ctx, false),
  },
  {
    name: 'AREAS',
    minArgs: 1,
    maxArgs: 1,
    args: ['ref'],
    call: ([ref]) => (ref as RefValue).areas.length,
  },
]);
