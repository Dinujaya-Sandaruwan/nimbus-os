import { isCellError, type CellError } from '../../model/values';
import { ArrayValue, MAX_ARRAY_CELLS } from '../calcValues';

import { integerArg } from './args';
import { NUM, VALUE } from './numberFunctions';
import { registerFunctions, type Arg, type CallContext } from './registry';
import { matrixOf } from './statCore';

/** Math & Trig: matrix arithmetic over ranges and arrays. */

/**
 * An argument as rows of numbers: an error in it is the result, and
 * anything else that isn't a number (blank, text, a logical) is #VALUE!.
 */
function numbersMatrix(arg: Arg | undefined, ctx: CallContext): number[][] | CellError {
  const matrix = matrixOf(arg, ctx);
  if (isCellError(matrix)) return matrix;
  const rows: number[][] = [];
  let error: CellError | undefined;
  for (let r = 0; r < matrix.rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < matrix.cols; c++) {
      const value = matrix.get(r, c);
      if (typeof value === 'number') row.push(value);
      else if (isCellError(value)) return value;
      else error = VALUE;
    }
    rows.push(row);
  }
  return error ?? rows;
}

/** A square matrix argument, or #VALUE!. */
function squareMatrix(arg: Arg | undefined, ctx: CallContext): number[][] | CellError {
  const m = numbersMatrix(arg, ctx);
  if (isCellError(m)) return m;
  return m.every((row) => row.length === m.length) ? m : VALUE;
}

function at(m: number[][], r: number, c: number): number {
  return m[r]?.[c] ?? 0;
}

function swapRows(m: number[][], a: number, b: number) {
  const rowA = m[a];
  const rowB = m[b];
  if (rowA && rowB) {
    m[a] = rowB;
    m[b] = rowA;
  }
}

/** The row from `k` down with the largest entry in column `k`, for partial pivoting. */
function pivotRow(m: number[][], k: number): number {
  let best = k;
  for (let r = k + 1; r < m.length; r++)
    if (Math.abs(at(m, r, k)) > Math.abs(at(m, best, k))) best = r;
  return best;
}

/** The determinant by LU decomposition with partial pivoting. */
export function determinant(matrix: readonly (readonly number[])[]): number {
  const m = matrix.map((row) => [...row]);
  const n = m.length;
  let det = 1;
  for (let k = 0; k < n; k++) {
    const p = pivotRow(m, k);
    if (p !== k) {
      swapRows(m, p, k);
      det = -det;
    }
    const pivot = at(m, k, k);
    if (pivot === 0) return 0;
    det *= pivot;
    for (let r = k + 1; r < n; r++) {
      const row = m[r] ?? [];
      const factor = at(m, r, k) / pivot;
      for (let c = k + 1; c < n; c++) row[c] = at(m, r, c) - factor * at(m, k, c);
    }
  }
  return det;
}

/** The inverse by Gauss-Jordan elimination with partial pivoting; undefined when singular. */
export function inverse(matrix: readonly (readonly number[])[]): number[][] | undefined {
  const n = matrix.length;
  let scale = 0;
  for (const row of matrix) for (const x of row) scale = Math.max(scale, Math.abs(x));
  const m = matrix.map((row, r) => [
    ...row,
    ...Array.from({ length: n }, (_, c) => (c === r ? 1 : 0)),
  ]);
  for (let k = 0; k < n; k++) {
    const p = pivotRow(m, k);
    swapRows(m, p, k);
    const pivot = at(m, k, k);
    if (Math.abs(pivot) <= scale * n * Number.EPSILON) return undefined;
    const pivotRowValues = m[k] ?? [];
    for (let c = 0; c < 2 * n; c++) pivotRowValues[c] = at(m, k, c) / pivot;
    for (let r = 0; r < n; r++) {
      if (r === k) continue;
      const row = m[r] ?? [];
      const factor = at(m, r, k);
      if (factor === 0) continue;
      for (let c = 0; c < 2 * n; c++) row[c] = at(m, r, c) - factor * at(m, k, c);
    }
  }
  return m.map((row) => row.slice(n).map((x) => (x === 0 ? 0 : x)));
}

registerFunctions([
  {
    name: 'MMULT',
    minArgs: 2,
    maxArgs: 2,
    args: ['any', 'any'],
    call: ([a, b], ctx) => {
      const left = numbersMatrix(a, ctx);
      if (isCellError(left)) return left;
      const right = numbersMatrix(b, ctx);
      if (isCellError(right)) return right;
      const inner = right.length;
      const cols = right[0]?.length ?? 0;
      if (left.some((row) => row.length !== inner)) return VALUE;
      if (left.length * cols > MAX_ARRAY_CELLS) return NUM;
      return ArrayValue.build(left.length, cols, (r, c) => {
        let total = 0;
        for (let k = 0; k < inner; k++) total += at(left, r, k) * at(right, k, c);
        return Number.isFinite(total) ? total : NUM;
      });
    },
  },
  {
    name: 'MDETERM',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([array], ctx) => {
      const m = squareMatrix(array, ctx);
      if (isCellError(m)) return m;
      const det = determinant(m);
      return Number.isFinite(det) ? det : NUM;
    },
  },
  {
    name: 'MINVERSE',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([array], ctx) => {
      const m = squareMatrix(array, ctx);
      if (isCellError(m)) return m;
      const inv = inverse(m);
      if (!inv || inv.some((row) => row.some((x) => !Number.isFinite(x)))) return NUM;
      return ArrayValue.fromRows(inv);
    },
  },
  {
    name: 'MUNIT',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([dimension]) => {
      const n = integerArg(dimension);
      if (isCellError(n)) return n;
      if (n < 1) return VALUE;
      if (n * n > MAX_ARRAY_CELLS) return NUM;
      return ArrayValue.build(n, n, (r, c) => (r === c ? 1 : 0));
    },
  },
]);
