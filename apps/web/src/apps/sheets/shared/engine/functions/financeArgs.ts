import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Value } from '../calcValues';
import { checkNumber, textToNumber, toNumber } from '../coerce';

import { numberArg, scalarArg, valuesInOrder } from './args';
import type { Arg, CallContext, FunctionDef } from './registry';

/**
 * Shared plumbing for the Financial functions: most take a handful of
 * numbers, some optional, and give one number.
 */

export const NUM = cellError('#NUM!');
export const VALUE = cellError('#VALUE!');
export const DIV0 = cellError('#DIV/0!');

/** What a numeric function works out from its arguments, already read as numbers. */
export type NumericCompute = (n: readonly number[], ctx: CallContext) => number | CellError;

/**
 * A function of numbers only. `defaults` has one entry per argument: a
 * number for an optional argument (used when it is left out or empty), or
 * undefined for a required one (an empty cell there reads as 0). Every
 * argument is a 'value', so arrays lift; the result is checked for
 * overflow.
 */
export function numericFunction(
  name: string,
  minArgs: number,
  defaults: readonly (number | undefined)[],
  compute: NumericCompute,
): FunctionDef {
  return {
    name,
    minArgs,
    maxArgs: defaults.length,
    args: defaults.map(() => 'value' as const),
    call: (args, ctx) => {
      const numbers: number[] = [];
      for (let i = 0; i < defaults.length; i++) {
        const arg = args[i];
        const fallback = defaults[i];
        const n =
          fallback !== undefined && (arg === undefined || arg === null) ? fallback : numberArg(arg);
        if (isCellError(n)) return n;
        numbers.push(n);
      }
      const result = compute(numbers, ctx);
      return isCellError(result) ? result : checkNumber(result);
    },
  };
}

/**
 * The numbers in cash-flow arguments, in order, as NPV and IRR read them:
 * numbers in references and arrays (text, logicals and blanks there are
 * skipped, errors returned); typed arguments count if they read as
 * numbers, and text that doesn't is skipped.
 */
export function cashFlows(args: readonly Arg[], ctx: CallContext): number[] | CellError {
  const flows: number[] = [];
  for (const arg of args) {
    const values =
      arg instanceof RefValue
        ? valuesInOrder(arg, ctx)
        : arg instanceof ArrayValue
          ? arg.data
          : undefined;
    if (values) {
      for (const value of values) {
        if (typeof value === 'number') flows.push(value);
        else if (isCellError(value)) return value;
      }
      continue;
    }
    const value = scalarArg(arg);
    if (typeof value === 'string') {
      const n = textToNumber(value);
      if (n !== undefined) flows.push(n);
      continue;
    }
    const n = toNumber(value);
    if (isCellError(n)) return n;
    flows.push(n);
  }
  return flows;
}

/**
 * Every value of an array argument as numbers, row by row, blanks
 * included: XNPV and XIRR pair values with dates by position, so anything
 * that isn't a number is #VALUE!.
 */
export function numberList(arg: Arg | undefined, ctx: CallContext): number[] | CellError {
  const matrix = ctx.matrix((arg ?? null) as Value);
  if (isCellError(matrix)) return matrix;
  const list: number[] = [];
  for (let r = 0; r < matrix.rows; r++)
    for (let c = 0; c < matrix.cols; c++) {
      const value = matrix.get(r, c);
      if (isCellError(value)) return value;
      if (typeof value !== 'number') return VALUE;
      list.push(value);
    }
  return list;
}
