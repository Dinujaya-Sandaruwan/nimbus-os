import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, type Lazy, type Matrix, type Scalar, type Value } from '../calcValues';
import { compareValues, toBool, toNumber } from '../coerce';

import { registerFunctions, type Arg, type CallContext } from './registry';

/** The dynamic array functions that pick from an array: FILTER, SORT, SORTBY, UNIQUE, TRANSPOSE. */

const VALUE = cellError('#VALUE!');
const CALC = cellError('#CALC!');

/** An argument as a matrix: a scalar is 1 by 1; an error argument is the result. */
export function matrixOf(arg: Arg | undefined, ctx: CallContext): Matrix | CellError {
  const value = (arg ?? null) as Value;
  if (isCellError(value)) return value;
  return ctx.matrix(value);
}

/** The numbers of an argument, row by row, for lists like SORT's sort_index; #VALUE! for text. */
export function numbersOf(arg: Arg | undefined, ctx: CallContext): number[] | CellError {
  const matrix = matrixOf(arg, ctx);
  if (isCellError(matrix)) return matrix;
  const numbers: number[] = [];
  for (let r = 0; r < matrix.rows; r++)
    for (let c = 0; c < matrix.cols; c++) {
      const n = toNumber(matrix.get(r, c));
      if (isCellError(n)) return n;
      numbers.push(Math.trunc(n));
    }
  return numbers;
}

/** The rows of a matrix (or its columns, `byCol`) as arrays of values. */
function linesOf(matrix: Matrix, byCol: boolean): Scalar[][] {
  const count = byCol ? matrix.cols : matrix.rows;
  const length = byCol ? matrix.rows : matrix.cols;
  return Array.from({ length: count }, (_, i) =>
    Array.from({ length }, (_, j) => (byCol ? matrix.get(j, i) : matrix.get(i, j))),
  );
}

/** Lines back into an array, as rows or (`byCol`) columns; #CALC! when there are none. */
function fromLines(lines: readonly (readonly Scalar[])[], byCol: boolean): Value {
  if (lines.length === 0) return CALC;
  const length = lines[0]?.length ?? 0;
  return byCol
    ? ArrayValue.build(length, lines.length, (r, c) => lines[c]?.[r] ?? null)
    : ArrayValue.build(lines.length, length, (r, c) => lines[r]?.[c] ?? null);
}

function sortRank(value: Scalar): number {
  if (value === null) return 4;
  switch (typeof value) {
    case 'number':
      return 0;
    case 'string':
      return 1;
    case 'boolean':
      return 2;
    default:
      return 3;
  }
}

/**
 * Excel's sort order: numbers, text, logicals, errors, with `order` -1
 * reversing it. Blanks always go last.
 */
export function sortCompare(a: Scalar, b: Scalar, order: number): number {
  const rankA = sortRank(a);
  const rankB = sortRank(b);
  if (rankA === 4 || rankB === 4) return rankA === rankB ? 0 : rankA === 4 ? 1 : -1;
  if (rankA !== rankB) return (rankA < rankB ? -1 : 1) * order;
  if (rankA === 3) return 0;
  return compareValues(a as number, b as number) * order;
}

/** One key of a sort: a value per line, and the direction. */
interface SortKey {
  values: readonly Scalar[];
  order: number;
}

/** Sorts lines by keys, stably, and puts them back into an array. */
function sortLines(lines: Scalar[][], keys: readonly SortKey[], byCol: boolean): Value {
  const indices = lines.map((_, i) => i);
  indices.sort((a, b) => {
    for (const { values, order } of keys) {
      const c = sortCompare(values[a] ?? null, values[b] ?? null, order);
      if (c !== 0) return c;
    }
    return a - b;
  });
  return fromLines(
    indices.map((i) => lines[i] ?? []),
    byCol,
  );
}

function sortOrders(arg: Arg | undefined, ctx: CallContext): number[] | CellError {
  if (arg === undefined || arg === null) return [1];
  const orders = numbersOf(arg, ctx);
  if (isCellError(orders)) return orders;
  return orders.every((order) => order === 1 || order === -1) ? orders : VALUE;
}

/** SORT: the rows (or columns) of an array in order of one or more of its columns (or rows). */
function sort(args: readonly Arg[], ctx: CallContext): Value {
  const [arrayArg, indexArg, orderArg, byColArg] = args;
  const matrix = matrixOf(arrayArg, ctx);
  if (isCellError(matrix)) return matrix;
  const byCol = byColArg === undefined || byColArg === null ? false : toBool(byColArg as Scalar);
  if (isCellError(byCol)) return byCol;
  const indexes = indexArg === undefined || indexArg === null ? [1] : numbersOf(indexArg, ctx);
  if (isCellError(indexes)) return indexes;
  const orders = sortOrders(orderArg, ctx);
  if (isCellError(orders)) return orders;
  if (orders.length !== 1 && orders.length !== indexes.length) return VALUE;
  const lines = linesOf(matrix, byCol);
  const width = byCol ? matrix.rows : matrix.cols;
  const keys: SortKey[] = [];
  for (const [i, index] of indexes.entries()) {
    if (index < 1 || index > width) return VALUE;
    keys.push({
      values: lines.map((line) => line[index - 1] ?? null),
      order: orders[orders.length === 1 ? 0 : i] ?? 1,
    });
  }
  return sortLines(lines, keys, byCol);
}

/** SORTBY: the rows (or columns) of an array in order of other rows or columns. */
function sortBy(args: readonly Arg[], ctx: CallContext): Value {
  const matrix = matrixOf(args[0], ctx);
  if (isCellError(matrix)) return matrix;
  const keys: SortKey[] = [];
  let byCol: boolean | undefined;
  for (let i = 1; i < args.length; i += 2) {
    const by = matrixOf(args[i], ctx);
    if (isCellError(by)) return by;
    const orders = sortOrders(args[i + 1], ctx);
    if (isCellError(orders)) return orders;
    if (orders.length !== 1) return VALUE;
    // A column of keys sorts rows; a row of keys sorts columns. Every key must agree.
    const column = by.cols === 1 && by.rows === matrix.rows;
    const row = by.rows === 1 && by.cols === matrix.cols;
    if (!column && !row) return VALUE;
    const keyByCol = !column;
    if (byCol !== undefined && byCol !== keyByCol) return VALUE;
    byCol = keyByCol;
    keys.push({
      values: linesOf(by, keyByCol).map((line) => line[0] ?? null),
      order: orders[0] ?? 1,
    });
  }
  return sortLines(linesOf(matrix, byCol ?? false), keys, byCol ?? false);
}

/** A key that is the same for values UNIQUE counts as equal: ignoring case, not type. */
function uniqueKey(line: readonly Scalar[]): string {
  return line
    .map((value) => {
      if (value === null) return '_';
      if (typeof value === 'string') return `s${value.toLowerCase()}`;
      if (typeof value === 'number') return `n${String(value)}`;
      if (typeof value === 'boolean') return `b${String(value)}`;
      return `e${value.error}`;
    })
    .join('\u0000');
}

/** UNIQUE: the distinct rows (or columns), or with exactly_once those that appear once. */
function unique(args: readonly Arg[], ctx: CallContext): Value {
  const [arrayArg, byColArg, onceArg] = args;
  const matrix = matrixOf(arrayArg, ctx);
  if (isCellError(matrix)) return matrix;
  const byCol = byColArg === undefined || byColArg === null ? false : toBool(byColArg as Scalar);
  if (isCellError(byCol)) return byCol;
  const once = onceArg === undefined || onceArg === null ? false : toBool(onceArg as Scalar);
  if (isCellError(once)) return once;
  const counts = new Map<string, { line: Scalar[]; count: number }>();
  for (const line of linesOf(matrix, byCol)) {
    const key = uniqueKey(line);
    const seen = counts.get(key);
    if (seen) seen.count++;
    else counts.set(key, { line, count: 1 });
  }
  const kept = [...counts.values()].filter((entry) => !once || entry.count === 1);
  return fromLines(
    kept.map((entry) => entry.line),
    byCol,
  );
}

/** FILTER: the rows (or columns) of an array where `include` is TRUE. */
function filter(args: readonly Arg[], ctx: CallContext): Value {
  const [arrayArg, includeArg, ifEmpty] = args;
  const matrix = matrixOf(arrayArg, ctx);
  if (isCellError(matrix)) return matrix;
  const include = matrixOf(includeArg, ctx);
  if (isCellError(include)) return include;
  let byCol: boolean;
  if (include.cols === 1 && include.rows === matrix.rows) byCol = false;
  else if (include.rows === 1 && include.cols === matrix.cols) byCol = true;
  else return VALUE;
  const lines = linesOf(matrix, byCol);
  const kept: Scalar[][] = [];
  for (const [i, line] of lines.entries()) {
    const flag = byCol ? include.get(0, i) : include.get(i, 0);
    if (isCellError(flag)) return flag;
    const keep = typeof flag === 'string' ? VALUE : toBool(flag);
    if (isCellError(keep)) return keep;
    if (keep) kept.push(line);
  }
  if (kept.length > 0) return fromLines(kept, byCol);
  const fallback = ifEmpty as Lazy | undefined;
  return fallback && fallback.node.type !== 'missing' ? fallback.value() : CALC;
}

registerFunctions([
  {
    name: 'FILTER',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'any', 'lazy'],
    call: filter,
  },
  {
    name: 'SORT',
    minArgs: 1,
    maxArgs: 4,
    args: ['any', 'any', 'any', 'value'],
    call: sort,
  },
  {
    name: 'SORTBY',
    minArgs: 2,
    maxArgs: 255,
    args: ['any', 'any', 'any'],
    repeat: 2,
    call: sortBy,
  },
  {
    name: 'UNIQUE',
    minArgs: 1,
    maxArgs: 3,
    args: ['any', 'value', 'value'],
    call: unique,
  },
  {
    name: 'TRANSPOSE',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([arrayArg], ctx) => {
      const matrix = matrixOf(arrayArg, ctx);
      if (isCellError(matrix)) return matrix;
      return ArrayValue.build(matrix.cols, matrix.rows, (r, c) => matrix.get(c, r));
    },
  },
]);
