import { cellError, isCellError } from '../../model/values';
import { ArrayValue, MAX_ARRAY_CELLS, type RefValue } from '../calcValues';
import { checkNumber } from '../coerce';

import {
  forEachNumber,
  integerArg,
  numberArg,
  optionalIntegerArg,
  optionalNumberArg,
  scalarArg,
} from './args';
import { forEachMatch, parseCriteria, sizedLike } from './criteria';
import { registerFunctions } from './registry';

/** Math & Trig functions. */

const VALUE = cellError('#VALUE!');
const CALC = cellError('#CALC!');

/** `n` times ten to the `k`, exactly as decimal text would give it. */
export function shiftDecimal(n: number, k: number): number {
  const [mantissa = '0', exponent = '0'] = String(n).split('e');
  return Number(`${mantissa}e${Number(exponent) + k}`);
}

/**
 * Rounds half away from zero at `digits` decimal places (negative digits
 * round to tens, hundreds...), on the number as Excel shows it to 15
 * significant digits, so ROUND(2.675, 2) is 2.68 as in Excel.
 */
export function roundHalfAway(x: number, digits: number): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  if (digits > 308) return x;
  if (digits < -308) return 0;
  const shown = Math.abs(Number(x.toPrecision(15)));
  const rounded = shiftDecimal(Math.round(shiftDecimal(shown, digits)), -digits);
  return x < 0 ? -rounded : rounded;
}

registerFunctions([
  {
    name: 'SUM',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let total = 0;
      const error = forEachNumber(args, ctx, (n) => (total += n));
      return error ?? checkNumber(total);
    },
  },
  {
    name: 'ABS',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([number]) => {
      const n = numberArg(number);
      return isCellError(n) ? n : Math.abs(n);
    },
  },
  {
    name: 'ROUND',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([number, digits]) => {
      const n = numberArg(number);
      if (isCellError(n)) return n;
      const d = integerArg(digits);
      return isCellError(d) ? d : checkNumber(roundHalfAway(n, d));
    },
  },
  {
    name: 'SUMIF',
    minArgs: 2,
    maxArgs: 3,
    args: ['ref', 'value', 'ref'],
    call: ([range, criteria, sumRange], ctx) => {
      const area = (range as RefValue).area;
      const sumArea = sumRange === undefined ? area : (sumRange as RefValue).area;
      if (!area || !sumArea) return VALUE;
      const target = sizedLike(sumArea, area);
      const conditions = [{ area, criteria: parseCriteria(scalarArg(criteria)) }];
      let total = 0;
      forEachMatch(ctx, conditions, target, (dRow, dCol) => {
        const value = ctx.cellValue(target.sheetId, target.top + dRow, target.left + dCol);
        if (typeof value === 'number') total += value;
      });
      return checkNumber(total);
    },
  },
  {
    name: 'RAND',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    volatile: true,
    call: (_args, ctx) => ctx.random(),
  },
  {
    name: 'SEQUENCE',
    minArgs: 1,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'value'],
    call: ([rowsArg, colsArg, startArg, stepArg]) => {
      const rows = optionalIntegerArg(rowsArg, 1);
      if (isCellError(rows)) return rows;
      const cols = optionalIntegerArg(colsArg, 1);
      if (isCellError(cols)) return cols;
      const start = optionalNumberArg(startArg, 1);
      if (isCellError(start)) return start;
      const step = optionalNumberArg(stepArg, 1);
      if (isCellError(step)) return step;
      if (rows < 0 || cols < 0) return VALUE;
      if (rows === 0 || cols === 0) return CALC;
      if (rows * cols > MAX_ARRAY_CELLS) return cellError('#NUM!');
      return ArrayValue.build(rows, cols, (row, col) => start + (row * cols + col) * step);
    },
  },
]);
