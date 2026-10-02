import type { RangeRef } from '../model/address';
import { cellError, type CellError, type CellValue } from '../model/values';

import type { Node } from './ast';

/**
 * What evaluating part of a formula gives: a single value, a reference to
 * cells, or an array. Formulas only store scalars in cells; references and
 * arrays live while a formula calculates (and arrays spill).
 */

/** A single value; null is blank: an empty cell or an omitted argument. */
export type Scalar = CellValue;

/** A rectangle of cells on one sheet. */
export interface Area extends RangeRef {
  sheetId: number;
}

/**
 * A reference: one or more areas (several from the union operator or a 3D
 * reference). Functions like SUM read its cells; operators read it as an
 * array of its values.
 */
export class RefValue {
  constructor(readonly areas: readonly Area[]) {}

  /** The only area, or undefined for a multi-area reference. */
  get area(): Area | undefined {
    return this.areas.length === 1 ? this.areas[0] : undefined;
  }

  /** Whether this is exactly one cell. */
  get isCell(): boolean {
    const a = this.area;
    return a !== undefined && a.top === a.bottom && a.left === a.right;
  }

  static cell(sheetId: number, row: number, col: number): RefValue {
    return new RefValue([{ sheetId, top: row, left: col, bottom: row, right: col }]);
  }
}

/** Anything with rows and columns of values: an array, or a view of an area. */
export interface Matrix {
  readonly rows: number;
  readonly cols: number;
  /** The value at a 0-based position inside the matrix. */
  get(row: number, col: number): Scalar;
}

/** An array of values, as `{1,2;3,4}` or a function's array result, stored row by row. */
export class ArrayValue implements Matrix {
  constructor(
    readonly rows: number,
    readonly cols: number,
    readonly data: Scalar[],
  ) {}

  get(row: number, col: number): Scalar {
    return this.data[row * this.cols + col] ?? null;
  }

  /** An array built from rows of equal length. */
  static fromRows(rows: readonly (readonly Scalar[])[]): ArrayValue {
    const cols = rows[0]?.length ?? 0;
    return new ArrayValue(rows.length, cols, rows.flat());
  }

  /** A `rows` by `cols` array with each value from `fill`. */
  static build(rows: number, cols: number, fill: (row: number, col: number) => Scalar): ArrayValue {
    const data: Scalar[] = new Array<Scalar>(rows * cols);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) data[r * cols + c] = fill(r, c);
    return new ArrayValue(rows, cols, data);
  }

  /** A copy of any matrix as an array. */
  static from(matrix: Matrix): ArrayValue {
    return matrix instanceof ArrayValue
      ? matrix
      : ArrayValue.build(matrix.rows, matrix.cols, (r, c) => matrix.get(r, c));
  }
}

/**
 * A function made by LAMBDA. It is a value like any other: LET and defined
 * names can name it, functions like MAP take it, and `(...)` after it (or
 * after its name) calls it. Anywhere a plain value is wanted it reads as a
 * 1-by-1 array holding #CALC!, which is what a LAMBDA left uncalled in a
 * cell shows in Excel; so only code that looks for a LambdaValue can call it.
 */
export class LambdaValue extends ArrayValue {
  constructor(
    /** The parameter names, upper case. */
    readonly params: readonly string[],
    readonly body: Node,
    /** The LET names and parameters in force where LAMBDA was written, keyed upper case. */
    readonly closure: ReadonlyMap<string, Value> | undefined,
  ) {
    super(1, 1, [cellError('#CALC!')]);
  }
}

/** Anything evaluating part of a formula can give. */
export type Value = Scalar | RefValue | ArrayValue;

/** An argument left unevaluated until the function asks (IF, CHOOSE, LET). */
export interface Lazy {
  readonly node: Node;
  /** Evaluates the argument where the function was called. */
  value(): Value;
}

export function isScalar(value: Value): value is Scalar {
  return !(value instanceof RefValue) && !(value instanceof ArrayValue);
}

/** The largest array Sheets will build, so a stray A:XFD can't exhaust memory. */
export const MAX_ARRAY_CELLS = 16_000_000;

/**
 * Values of two shapes laid over each other as Excel does for array
 * arithmetic: a single value or 1-by-1 array repeats everywhere, a single
 * row repeats down and a single column across; positions one side
 * doesn't reach are #N/A.
 */
export function broadcastShape(shapes: readonly (Matrix | undefined)[]): {
  rows: number;
  cols: number;
} {
  let rows = 1;
  let cols = 1;
  for (const shape of shapes) {
    if (!shape) continue;
    rows = Math.max(rows, shape.rows);
    cols = Math.max(cols, shape.cols);
  }
  return { rows, cols };
}

/** The value of `matrix` at a broadcast position (see broadcastShape). */
export function broadcastAt(matrix: Matrix, row: number, col: number): Scalar {
  const r = matrix.rows === 1 ? 0 : row;
  const c = matrix.cols === 1 ? 0 : col;
  return r < matrix.rows && c < matrix.cols ? matrix.get(r, c) : cellError('#N/A');
}

/** The first error among values, if any. */
export function firstError(...values: Scalar[]): CellError | undefined {
  for (const value of values) if (value !== null && typeof value === 'object') return value;
  return undefined;
}
