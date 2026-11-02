import { cellError, isCellError, type CellError } from '../../model/values';
import { RefValue, type Matrix, type Scalar, type Value } from '../calcValues';
import { compareValues } from '../coerce';

import { wildcardRegExp } from './criteria';
import type { CallContext } from './registry';

/**
 * How the lookup functions (VLOOKUP, MATCH, XLOOKUP and the rest) search a
 * row or column: exact matches with or without wildcards, Excel's binary
 * search for sorted data, and XLOOKUP's next-smaller and next-larger.
 */

const VALUE = cellError('#VALUE!');

/** A matrix that knows how far its values reach, so whole columns search only what they hold. */
export interface SearchMatrix extends Matrix {
  /** Rows from the top that may hold values; the rest are blank. */
  readonly usedRows: number;
  /** Columns from the left that may hold values. */
  readonly usedCols: number;
}

/** Below this many cells a reference isn't worth trimming to its stored values. */
const TRIM_THRESHOLD = 4096;

/**
 * A value to search as a matrix: references are read on demand and know
 * the last row and column holding anything. #VALUE! for a reference of
 * several areas.
 */
export function searchMatrix(value: Value, ctx: CallContext): SearchMatrix | CellError {
  const matrix = ctx.matrix(value);
  if (isCellError(matrix)) return matrix;
  let usedRows = matrix.rows;
  let usedCols = matrix.cols;
  const area = value instanceof RefValue ? value.area : undefined;
  if (area && matrix.rows * matrix.cols > TRIM_THRESHOLD) {
    let lastRow = -1;
    let lastCol = -1;
    ctx.forEachValue(value as RefValue, (_value, row, col) => {
      if (row > lastRow) lastRow = row;
      if (col > lastCol) lastCol = col;
    });
    usedRows = lastRow < 0 ? 0 : lastRow - area.top + 1;
    usedCols = lastCol < 0 ? 0 : lastCol - area.left + 1;
  }
  return {
    rows: matrix.rows,
    cols: matrix.cols,
    usedRows,
    usedCols,
    get: (row, col) => (row < usedRows && col < usedCols ? matrix.get(row, col) : null),
  };
}

/** A row or column of values to search. */
export interface LookupVector {
  readonly length: number;
  /** Positions from the start that may hold values; the rest are blank. */
  readonly used: number;
  get(index: number): Scalar;
}

/** Row `index` of a matrix (`byRow`) or column `index`, as a vector. */
export function lineOf(matrix: SearchMatrix, byRow: boolean, index: number): LookupVector {
  return byRow
    ? { length: matrix.cols, used: matrix.usedCols, get: (i) => matrix.get(index, i) }
    : { length: matrix.rows, used: matrix.usedRows, get: (i) => matrix.get(i, index) };
}

/** A one-row or one-column matrix as a vector, or undefined when it is neither. */
export function vectorOf(matrix: SearchMatrix): LookupVector | undefined {
  if (matrix.cols === 1) return lineOf(matrix, false, 0);
  if (matrix.rows === 1) return lineOf(matrix, true, 0);
  return undefined;
}

function kind(value: Scalar): 'number' | 'string' | 'boolean' | undefined {
  const type = typeof value;
  return type === 'number' || type === 'string' || type === 'boolean' ? type : undefined;
}

/** Whether a value can be ordered against the lookup value: the same type, not blank or an error. */
function comparable(value: Scalar, target: Scalar): value is number | string | boolean {
  return value !== null && kind(value) !== undefined && kind(value) === kind(target);
}

function compare(value: Scalar, target: Scalar): number {
  return compareValues(value as number | string | boolean, target as number | string | boolean);
}

/** A test for values equal to `target`, with `*`, `?` and `~` wildcards when `wildcards`. */
export function equalTo(target: Scalar, wildcards: boolean): (value: Scalar) => boolean {
  if (typeof target === 'string' && wildcards && /[*?~]/.test(target)) {
    const pattern = wildcardRegExp(target);
    return (value) => typeof value === 'string' && pattern.test(value);
  }
  if (target === null) return (value) => value === null;
  return (value) => comparable(value, target) && compare(value, target) === 0;
}

/** The first (or with `reverse`, last) position equal to `target`, or -1. */
export function exactIndex(
  vector: LookupVector,
  target: Scalar,
  wildcards: boolean,
  reverse = false,
): number {
  const equal = equalTo(target, wildcards);
  // A blank lookup value also matches the blanks after the last stored value.
  const trailingBlank = target === null && vector.used < vector.length;
  if (reverse) {
    if (trailingBlank) return vector.length - 1;
    for (let i = vector.used - 1; i >= 0; i--) if (equal(vector.get(i))) return i;
    return -1;
  }
  for (let i = 0; i < vector.used; i++) if (equal(vector.get(i))) return i;
  return trailingBlank ? vector.used : -1;
}

/**
 * Excel's binary search: the last position whose value sorts at or before
 * `target` (ascending, or `descending`), looking only at values of the
 * lookup value's type. Others are stepped over as if absent, as Excel
 * does, so a column of numbers with stray text still searches. -1 when
 * every value sorts after the target.
 */
export function binaryIndex(vector: LookupVector, target: Scalar, descending = false): number {
  if (kind(target) === undefined) return -1;
  const atOrBefore = (value: Scalar) => {
    const order = compare(value, target);
    return descending ? order >= 0 : order <= 0;
  };
  let lo = 0;
  let hi = vector.used - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    let probe = mid;
    while (probe >= lo && !comparable(vector.get(probe), target)) probe--;
    if (probe < lo) {
      lo = mid + 1;
      continue;
    }
    if (atOrBefore(vector.get(probe))) {
      found = probe;
      lo = mid + 1;
    } else hi = probe - 1;
  }
  return found;
}

/** The next position after `index` holding a value of the target's type, or -1. */
function nextComparable(vector: LookupVector, target: Scalar, index: number): number {
  for (let i = index + 1; i < vector.used; i++) if (comparable(vector.get(i), target)) return i;
  return -1;
}

/** XLOOKUP's match_mode: exact, exact or next smaller, exact or next larger, wildcard. */
export type XMatchMode = 0 | -1 | 1 | 2;
/** XLOOKUP's search_mode: first to last, last to first, binary ascending, binary descending. */
export type XSearchMode = 1 | -1 | 2 | -2;

/** Reads match_mode and search_mode, or gives #VALUE! for anything Excel rejects. */
export function xModes(
  matchMode: number,
  searchMode: number,
): { match: XMatchMode; search: XSearchMode } | CellError {
  if (![0, -1, 1, 2].includes(matchMode) || ![1, -1, 2, -2].includes(searchMode)) return VALUE;
  if (matchMode === 2 && Math.abs(searchMode) === 2) return VALUE;
  return { match: matchMode as XMatchMode, search: searchMode as XSearchMode };
}

/** XLOOKUP and XMATCH's search: the position found, or -1. */
export function xIndex(
  vector: LookupVector,
  target: Scalar,
  match: XMatchMode,
  search: XSearchMode,
): number {
  if (search === 2 || search === -2) {
    const descending = search === -2;
    const at = binaryIndex(vector, target, descending);
    const exact = at >= 0 && compare(vector.get(at), target) === 0;
    if (match === 0) return exact ? at : -1;
    // Ascending, `at` is the next smaller; descending, the next larger.
    const wantsAt = descending ? match === 1 : match === -1;
    return exact || wantsAt ? at : nextComparable(vector, target, at);
  }
  if (match === 0 || match === 2) return exactIndex(vector, target, match === 2, search === -1);
  const equal = equalTo(target, false);
  let best = -1;
  let bestValue: Scalar = null;
  const n = vector.used;
  for (let step = 0; step < n; step++) {
    const i = search === -1 ? n - 1 - step : step;
    const value = vector.get(i);
    if (equal(value)) return i;
    if (!comparable(value, target)) continue;
    const order = compare(value, target);
    if (match === -1 ? order > 0 : order < 0) continue;
    if (
      best < 0 ||
      (match === -1 ? compare(value, bestValue) > 0 : compare(value, bestValue) < 0)
    ) {
      best = i;
      bestValue = value;
    }
  }
  return best;
}
