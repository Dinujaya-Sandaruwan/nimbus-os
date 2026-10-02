import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Matrix, type Scalar, type Value } from '../calcValues';
import { textToNumber, toNumber } from '../coerce';

import type { Arg, CallContext } from './registry';

/**
 * Helpers for reading function arguments the way Excel's functions do.
 */

const VALUE = cellError('#VALUE!');

/** A 'value' argument as a number; blank is 0, text is read, errors come back as they are. */
export function numberArg(arg: Arg | undefined): number | CellError {
  return toNumber(scalarArg(arg));
}

/** A 'value' argument as a whole number, truncated toward zero, as row and digit counts are. */
export function integerArg(arg: Arg | undefined): number | CellError {
  const n = numberArg(arg);
  return isCellError(n) ? n : Math.trunc(n);
}

/** An optional 'value' argument as a number: `fallback` when left out or empty. */
export function optionalNumberArg(arg: Arg | undefined, fallback: number): number | CellError {
  return arg === undefined || arg === null ? fallback : numberArg(arg);
}

/** An optional 'value' argument as a whole number: `fallback` when left out or empty. */
export function optionalIntegerArg(arg: Arg | undefined, fallback: number): number | CellError {
  return arg === undefined || arg === null ? fallback : integerArg(arg);
}
/** A 'value' or 'valueOrError' argument; null when the argument was left out. */
export function scalarArg(arg: Arg | undefined): Scalar {
  if (arg === undefined) return null;
  if (arg instanceof RefValue || arg instanceof ArrayValue || isLazy(arg)) return VALUE;
  return arg;
}

function isLazy(arg: Arg): arg is Exclude<Arg, Value> {
  return typeof arg === 'object' && arg !== null && 'node' in arg;
}

/**
 * A value as one scalar or a matrix, as operators read it: a one-cell
 * reference is its value; other references and arrays are matrices.
 */
export function operandOf(value: Value, ctx: CallContext): Scalar | Matrix {
  if (value instanceof RefValue) {
    const area = value.area;
    if (area && area.top === area.bottom && area.left === area.right)
      return ctx.cellValue(area.sheetId, area.top, area.left);
    return ctx.matrix(value);
  }
  return value;
}

/** Whether operandOf gave a matrix. */
export function isMatrix(value: Scalar | Matrix): value is Matrix {
  return value !== null && typeof value === 'object' && 'rows' in value;
}

/** How each kind of value counts towards a numeric aggregate (see forEachNumber). */
export interface NumberRules {
  /**
   * Arguments typed directly (not through a reference or array): numbers
   * count, logicals as 1 and 0, text is read as a number or is #VALUE!,
   * and a left-out argument is 0. True by default; COUNT passes false and
   * counts what reads as a number without failing.
   */
  strictDirect?: boolean;
  /** Logicals in references and arrays count as 1 and 0 (the `A` functions: AVERAGEA). */
  logicalsInRanges?: boolean;
  /** Text in references and arrays counts as 0 (the `A` functions). */
  textInRanges?: boolean;
  /** Errors in references and arrays are skipped rather than returned (COUNT). */
  ignoreErrors?: boolean;
}

/**
 * Visits the numbers in a function's arguments as SUM, AVERAGE, MIN and
 * MAX see them: numbers in references and arrays, skipping text, logicals
 * and blanks there; direct arguments coerced (see NumberRules). The first
 * error stops the visit and is returned.
 */
export function forEachNumber(
  args: readonly Arg[],
  ctx: CallContext,
  visit: (n: number) => unknown,
  rules: NumberRules = {},
): CellError | undefined {
  const {
    strictDirect = true,
    logicalsInRanges = false,
    textInRanges = false,
    ignoreErrors = false,
  } = rules;
  let error: CellError | undefined;
  const inRange = (value: Scalar): boolean => {
    if (typeof value === 'number') visit(value);
    else if (typeof value === 'boolean') {
      if (logicalsInRanges) visit(value ? 1 : 0);
    } else if (typeof value === 'string') {
      if (textInRanges) visit(0);
    } else if (value !== null && !ignoreErrors) {
      error = value;
      return false;
    }
    return true;
  };
  for (const arg of args) {
    if (arg instanceof RefValue) ctx.forEachValue(arg, inRange);
    else if (arg instanceof ArrayValue) {
      for (const value of arg.data) if (!inRange(value)) break;
    } else {
      const value = scalarArg(arg);
      if (isCellError(value)) {
        if (strictDirect) return value;
        continue;
      }
      if (typeof value === 'string') {
        const n = textToNumber(value);
        if (n !== undefined) visit(n);
        else if (strictDirect) return VALUE;
        continue;
      }
      const n = toNumber(value);
      if (!isCellError(n)) visit(n);
    }
    if (error) return error;
  }
  return undefined;
}

/** The numbers forEachNumber visits, or its error. */
export function collectNumbers(
  args: readonly Arg[],
  ctx: CallContext,
  rules?: NumberRules,
): number[] | CellError {
  const numbers: number[] = [];
  const error = forEachNumber(args, ctx, (n) => numbers.push(n), rules);
  return error ?? numbers;
}

/**
 * The non-empty values of a reference in reading order (each area row by
 * row), for functions where order matters, as CONCAT and TEXTJOIN.
 */
export function valuesInOrder(ref: RefValue, ctx: CallContext): Scalar[] {
  const values: Scalar[] = [];
  for (const area of ref.areas) {
    const cells: { row: number; col: number; value: Scalar }[] = [];
    ctx.forEachValue(new RefValue([area]), (value, row, col) => cells.push({ row, col, value }));
    cells.sort((a, b) => a.row - b.row || a.col - b.col);
    for (const cell of cells) values.push(cell.value);
  }
  return values;
}
