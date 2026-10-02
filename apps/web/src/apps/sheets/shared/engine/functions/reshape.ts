import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, MAX_ARRAY_CELLS, type Matrix, type Scalar, type Value } from '../calcValues';
import { toBool } from '../coerce';

import { integerArg, optionalIntegerArg, scalarArg } from './args';
import { matrixOf, numbersOf } from './dynamicArrays';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** The dynamic array functions that reshape arrays: VSTACK, TAKE, WRAPROWS, EXPAND and friends. */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');
const CALC = cellError('#CALC!');
const NA = cellError('#N/A');

/** An array of a size Sheets can hold, #CALC! when empty, or #NUM! when too big. */
function build(rows: number, cols: number, fill: (row: number, col: number) => Scalar): Value {
  if (rows <= 0 || cols <= 0) return CALC;
  if (rows * cols > MAX_ARRAY_CELLS) return NUM;
  return ArrayValue.build(rows, cols, fill);
}

function matricesOf(args: readonly Arg[], ctx: CallContext): Matrix[] | CellError {
  const matrices: Matrix[] = [];
  for (const arg of args) {
    const matrix = ctx.matrix((arg ?? null) as Value);
    if (isCellError(matrix)) return matrix;
    matrices.push(matrix);
  }
  return matrices;
}

/** VSTACK and HSTACK: arrays one after another, short ones padded with #N/A. */
function stack(args: readonly Arg[], ctx: CallContext, across: boolean): Value {
  const matrices = matricesOf(args, ctx);
  if (isCellError(matrices)) return matrices;
  const length = Math.max(...matrices.map((m) => (across ? m.rows : m.cols)));
  const total = matrices.reduce((sum, m) => sum + (across ? m.cols : m.rows), 0);
  // Where each array starts along the stacking direction.
  const starts: number[] = [];
  let at = 0;
  for (const m of matrices) {
    starts.push(at);
    at += across ? m.cols : m.rows;
  }
  const locate = (position: number) => {
    let i = starts.length - 1;
    while (i > 0 && (starts[i] ?? 0) > position) i--;
    return i;
  };
  const read = (along: number, side: number): Scalar => {
    const i = locate(along);
    const m = matrices[i];
    if (!m) return NA;
    const offset = along - (starts[i] ?? 0);
    if (across) return side < m.rows ? m.get(side, offset) : NA;
    return side < m.cols ? m.get(offset, side) : NA;
  };
  return across
    ? build(length, total, (r, c) => read(c, r))
    : build(total, length, (r, c) => read(r, c));
}

/** A count argument that may be left out or empty, as TAKE's rows: undefined when it is. */
function optionalCount(arg: Arg | undefined): number | CellError | undefined {
  return arg === undefined || arg === null ? undefined : integerArg(arg);
}

/**
 * The range of positions TAKE (or DROP, with `drop`) keeps of `size`, for
 * a count from the start (positive) or end (negative); undefined keeps all.
 */
function span(size: number, count: number | undefined, drop: boolean): [number, number] {
  if (count === undefined) return [0, size];
  const n = Math.min(Math.abs(count), size);
  if (drop) return count >= 0 ? [n, size] : [0, size - n];
  return count >= 0 ? [0, n] : [size - n, size];
}

/** TAKE and DROP: rows and columns from the start or end of an array. */
function takeOrDrop(args: readonly Arg[], ctx: CallContext, drop: boolean): Value {
  const [arrayArg, rowsArg, colsArg] = args;
  const matrix = matrixOf(arrayArg, ctx);
  if (isCellError(matrix)) return matrix;
  const rows = optionalCount(rowsArg);
  if (isCellError(rows)) return rows;
  const cols = optionalCount(colsArg);
  if (isCellError(cols)) return cols;
  if (!drop && (rows === 0 || cols === 0)) return CALC;
  const [top, bottom] = span(matrix.rows, rows, drop);
  const [left, right] = span(matrix.cols, cols, drop);
  return build(bottom - top, right - left, (r, c) => matrix.get(top + r, left + c));
}

/** CHOOSEROWS and CHOOSECOLS: the rows (or columns) at the given positions, negative from the end. */
function choose(args: readonly Arg[], ctx: CallContext, cols: boolean): Value {
  const matrix = matrixOf(args[0], ctx);
  if (isCellError(matrix)) return matrix;
  const size = cols ? matrix.cols : matrix.rows;
  const picked: number[] = [];
  for (const arg of args.slice(1)) {
    const numbers = numbersOf(arg, ctx);
    if (isCellError(numbers)) return numbers;
    for (const n of numbers) {
      if (n === 0 || Math.abs(n) > size) return VALUE;
      picked.push(n > 0 ? n - 1 : size + n);
    }
  }
  return cols
    ? build(matrix.rows, picked.length, (r, c) => matrix.get(r, picked[c] ?? 0))
    : build(picked.length, matrix.cols, (r, c) => matrix.get(picked[r] ?? 0, c));
}

/** TOCOL and TOROW: every value in one column (or row), maybe skipping blanks and errors. */
function flatten(args: readonly Arg[], ctx: CallContext, toRow: boolean): Value {
  const [arrayArg, ignoreArg, scanArg] = args;
  const matrix = matrixOf(arrayArg, ctx);
  if (isCellError(matrix)) return matrix;
  const ignore = optionalIntegerArg(ignoreArg, 0);
  if (isCellError(ignore)) return ignore;
  const byCol = scanArg === undefined || scanArg === null ? false : toBool(scanArg as Scalar);
  if (isCellError(byCol)) return byCol;
  if (ignore < 0 || ignore > 3) return VALUE;
  const values: Scalar[] = [];
  const outer = byCol ? matrix.cols : matrix.rows;
  const inner = byCol ? matrix.rows : matrix.cols;
  for (let i = 0; i < outer; i++)
    for (let j = 0; j < inner; j++) {
      const value = byCol ? matrix.get(j, i) : matrix.get(i, j);
      if (value === null && ignore & 1) continue;
      if (isCellError(value) && ignore & 2) continue;
      values.push(value);
    }
  return toRow
    ? build(1, values.length, (_r, c) => values[c] ?? null)
    : build(values.length, 1, (r) => values[r] ?? null);
}

/** A pad_with argument: #N/A when left out. */
function padOf(arg: Arg | undefined): Scalar {
  return arg === undefined ? NA : scalarArg(arg);
}

/** WRAPROWS and WRAPCOLS: a row or column folded into rows (or columns) of `count` values. */
function wrap(args: readonly Arg[], ctx: CallContext, cols: boolean): Value {
  const [vectorArg, countArg, padArg] = args;
  const matrix = matrixOf(vectorArg, ctx);
  if (isCellError(matrix)) return matrix;
  const count = integerArg(countArg);
  if (isCellError(count)) return count;
  if (matrix.rows !== 1 && matrix.cols !== 1) return VALUE;
  if (count < 1) return NUM;
  const length = matrix.rows * matrix.cols;
  const at = (i: number): Scalar =>
    i >= length ? padOf(padArg) : matrix.rows === 1 ? matrix.get(0, i) : matrix.get(i, 0);
  const lines = Math.ceil(length / count);
  return cols
    ? build(count, lines, (r, c) => at(c * count + r))
    : build(lines, count, (r, c) => at(r * count + c));
}

/** EXPAND: an array grown to `rows` by `cols`, padded with pad_with (#N/A). */
function expand(args: readonly Arg[], ctx: CallContext): Value {
  const [arrayArg, rowsArg, colsArg, padArg] = args;
  const matrix = matrixOf(arrayArg, ctx);
  if (isCellError(matrix)) return matrix;
  const rows = optionalCount(rowsArg) ?? matrix.rows;
  if (isCellError(rows)) return rows;
  const cols = optionalCount(colsArg) ?? matrix.cols;
  if (isCellError(cols)) return cols;
  if (rows < matrix.rows || cols < matrix.cols) return VALUE;
  const pad = padOf(padArg);
  return build(rows, cols, (r, c) => (r < matrix.rows && c < matrix.cols ? matrix.get(r, c) : pad));
}

registerFunctions([
  {
    name: 'VSTACK',
    minArgs: 1,
    maxArgs: 254,
    args: ['any'],
    call: (args, ctx) => stack(args, ctx, false),
  },
  {
    name: 'HSTACK',
    minArgs: 1,
    maxArgs: 254,
    args: ['any'],
    call: (args, ctx) => stack(args, ctx, true),
  },
  {
    name: 'TAKE',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'value', 'value'],
    call: (args, ctx) => takeOrDrop(args, ctx, false),
  },
  {
    name: 'DROP',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'value', 'value'],
    call: (args, ctx) => takeOrDrop(args, ctx, true),
  },
  {
    name: 'CHOOSEROWS',
    minArgs: 2,
    maxArgs: 254,
    args: ['any'],
    call: (args, ctx) => choose(args, ctx, false),
  },
  {
    name: 'CHOOSECOLS',
    minArgs: 2,
    maxArgs: 254,
    args: ['any'],
    call: (args, ctx) => choose(args, ctx, true),
  },
  {
    name: 'TOCOL',
    minArgs: 1,
    maxArgs: 3,
    args: ['any', 'value', 'value'],
    call: (args, ctx) => flatten(args, ctx, false),
  },
  {
    name: 'TOROW',
    minArgs: 1,
    maxArgs: 3,
    args: ['any', 'value', 'value'],
    call: (args, ctx) => flatten(args, ctx, true),
  },
  {
    name: 'WRAPROWS',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'value', 'valueOrError'],
    call: (args, ctx) => wrap(args, ctx, false),
  },
  {
    name: 'WRAPCOLS',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'value', 'valueOrError'],
    call: (args, ctx) => wrap(args, ctx, true),
  },
  {
    name: 'EXPAND',
    minArgs: 2,
    maxArgs: 4,
    args: ['any', 'value', 'value', 'valueOrError'],
    call: expand,
  },
]);
