import { cellError, isCellError, type CellError } from '../../model/values';
import { checkNumber } from '../coerce';

import { numberArg } from './args';
import type { FunctionDef } from './registry';

/**
 * Shared pieces for the Math & Trig and Statistical categories: a builder
 * for functions of plain numbers, and Excel's 15-digit view of a number.
 */

export const NUM = cellError('#NUM!');
export const DIV0 = cellError('#DIV/0!');
export const VALUE = cellError('#VALUE!');
export const NA = cellError('#N/A');

/** A number as Excel shows it, to 15 significant digits, dropping binary noise (0.1*3 is 0.3). */
export function to15(x: number): number {
  if (x === 0 || !Number.isFinite(x)) return x === 0 ? 0 : x;
  return Number(x.toPrecision(15));
}

/** `n` without the sign of a negative zero. */
export function unsignedZero(n: number): number {
  return n === 0 ? 0 : n;
}

/**
 * A worksheet function whose arguments are all single numbers: each is
 * read as `numberArg` reads it (blank 0, TRUE 1, text read or #VALUE!),
 * and an argument left out or empty takes its entry in `defaults` when it
 * has one. `fn` gets the numbers; a result that isn't finite is #NUM!.
 */
export function numberFunction(
  name: string,
  minArgs: number,
  maxArgs: number,
  fn: (n: number[]) => number | CellError,
  defaults: readonly (number | undefined)[] = [],
): FunctionDef {
  return {
    name,
    minArgs,
    maxArgs,
    args: Array.from({ length: Math.max(maxArgs, 1) }, () => 'value' as const),
    call: (args) => {
      const numbers: number[] = [];
      for (let i = 0; i < maxArgs; i++) {
        const arg = args[i];
        const fallback = defaults[i];
        if ((arg === undefined || arg === null) && fallback !== undefined) {
          numbers.push(fallback);
          continue;
        }
        const n = numberArg(arg);
        if (isCellError(n)) return n;
        numbers.push(n);
      }
      const result = fn(numbers);
      return isCellError(result) ? result : checkNumber(unsignedZero(result));
    },
  };
}
