import { isCellError, type CellError } from '../../model/values';
import type { Matrix, Value } from '../calcValues';

import { NA } from './numberFunctions';
import type { Arg, CallContext } from './registry';

/**
 * Number crunching shared by the Math & Trig and Statistical functions:
 * reading arguments as lists and pairs of numbers, and the measures
 * (mean, variance, percentiles...) several functions build on.
 */

/** An argument as rows and columns: a range, an array, or a single value as 1 by 1. */
export function matrixOf(arg: Arg | undefined, ctx: CallContext): Matrix | CellError {
  return ctx.matrix((arg ?? null) as Value);
}

/** Visits every value of a matrix, row by row; false from `visit` stops. */
export function forEachCell(
  matrix: Matrix,
  visit: (value: ReturnType<Matrix['get']>, index: number) => unknown,
): void {
  let index = 0;
  for (let r = 0; r < matrix.rows; r++)
    for (let c = 0; c < matrix.cols; c++) if (visit(matrix.get(r, c), index++) === false) return;
}

/**
 * The positions where both arguments hold numbers, as CORREL, SLOPE and
 * SUMXMY2 read their two arrays: other values (text, logicals, blanks) drop
 * the pair, an error in either is the result, and arrays with different
 * counts of values are #N/A.
 */
export function pairedNumbers(
  a: Arg | undefined,
  b: Arg | undefined,
  ctx: CallContext,
): { xs: number[]; ys: number[] } | CellError {
  const ma = matrixOf(a, ctx);
  if (isCellError(ma)) return ma;
  const mb = matrixOf(b, ctx);
  if (isCellError(mb)) return mb;
  if (ma.rows * ma.cols !== mb.rows * mb.cols) return NA;
  const xs: number[] = [];
  const ys: number[] = [];
  let error: CellError | undefined;
  const cols = mb.cols;
  forEachCell(ma, (x, i) => {
    const y = mb.get(Math.floor(i / cols), i % cols);
    if (isCellError(x)) error = x;
    else if (isCellError(y)) error = y;
    else if (typeof x === 'number' && typeof y === 'number') {
      xs.push(x);
      ys.push(y);
      return true;
    } else return true;
    return false;
  });
  return error ?? { xs, ys };
}

/** The arithmetic mean; NaN for no numbers. */
export function mean(xs: readonly number[]): number {
  let total = 0;
  for (const x of xs) total += x;
  return total / xs.length;
}

/** The sum of squared deviations from the mean, worked out in two passes for accuracy. */
export function sumSquares(xs: readonly number[]): number {
  const m = mean(xs);
  let total = 0;
  for (const x of xs) total += (x - m) ** 2;
  return total;
}

/** The sum of products of deviations of two equal-length lists from their means. */
export function sumProducts(xs: readonly number[], ys: readonly number[]): number {
  const mx = mean(xs);
  const my = mean(ys);
  let total = 0;
  for (let i = 0; i < xs.length; i++) total += ((xs[i] ?? 0) - mx) * ((ys[i] ?? 0) - my);
  return total;
}
