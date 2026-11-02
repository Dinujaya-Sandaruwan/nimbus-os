import { isCellError } from '../../model/values';
import { ArrayValue, RefValue, type Scalar, type Value } from '../calcValues';

import { integerArg, isMatrix, operandOf } from './args';
import { NUM, VALUE } from './numberFunctions';
import { getFunction, registerFunctions, type Arg, type CallContext } from './registry';

/**
 * Math & Trig: SUBTOTAL and AGGREGATE, which total a list the way another
 * function does while leaving out hidden rows, error values and the
 * results of other SUBTOTAL and AGGREGATE calls inside it (so grand
 * totals don't count subtotals twice).
 */

/** SUBTOTAL's functions by number (1-11; 101-111 are the same ignoring hidden rows). */
const SUBTOTAL_FUNCTIONS = [
  'AVERAGE',
  'COUNT',
  'COUNTA',
  'MAX',
  'MIN',
  'PRODUCT',
  'STDEV',
  'STDEVP',
  'SUM',
  'VAR',
  'VARP',
] as const;

/** AGGREGATE's functions by number: 1-13 take references, 14-19 an array and k. */
const AGGREGATE_FUNCTIONS = [
  'AVERAGE',
  'COUNT',
  'COUNTA',
  'MAX',
  'MIN',
  'PRODUCT',
  'STDEV.S',
  'STDEV.P',
  'SUM',
  'VAR.S',
  'VAR.P',
  'MEDIAN',
  'MODE.SNGL',
  'LARGE',
  'SMALL',
  'PERCENTILE.INC',
  'QUARTILE.INC',
  'PERCENTILE.EXC',
  'QUARTILE.EXC',
] as const;

const TOTALS = new Set(['SUBTOTAL', 'AGGREGATE']);

/** Whether a parsed formula calls SUBTOTAL or AGGREGATE anywhere in it. */
function callsTotal(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(callsTotal);
  if (typeof node !== 'object' || node === null) return false;
  if ('type' in node && node.type === 'call' && 'name' in node && TOTALS.has(String(node.name)))
    return true;
  return Object.values(node).some(callsTotal);
}

/** What to leave out of a reference's values. */
interface Skip {
  /** Rows hidden by hand as well as by a filter (otherwise only filtered rows). */
  hidden: boolean;
  /** Cells whose formula calls SUBTOTAL or AGGREGATE. */
  totals: boolean;
  errors: boolean;
}

/** The values of references, row by row, less what `skip` leaves out. */
function keptValues(refs: readonly RefValue[], ctx: CallContext, skip: Skip): Scalar[] {
  const values: Scalar[] = [];
  for (const ref of refs)
    ctx.forEachValue(ref, (value, row, col, sheetId) => {
      const hidden = ctx.rowHidden(sheetId, row);
      if (hidden === 'filtered' || (hidden && skip.hidden)) return;
      if (skip.errors && isCellError(value)) return;
      if (skip.totals && callsTotal(ctx.cellFormula(sheetId, row, col))) return;
      values.push(value);
    });
  return values;
}

/** Values as a one-column array, the way the function they're passed to reads a range. */
function column(values: readonly Scalar[]): ArrayValue {
  return new ArrayValue(values.length, 1, [...values]);
}

/** Calls the function called `name` with `args`. */
function callNamed(name: string, args: readonly Arg[], ctx: CallContext): Value {
  const def = getFunction(name);
  return def ? def.call(args, ctx) : VALUE;
}

registerFunctions([
  {
    name: 'SUBTOTAL',
    minArgs: 2,
    maxArgs: 255,
    args: ['value', 'ref'],
    call: ([fnArg, ...refs], ctx) => {
      const fn = integerArg(fnArg);
      if (isCellError(fn)) return fn;
      const name = SUBTOTAL_FUNCTIONS[(fn > 100 ? fn - 100 : fn) - 1];
      if (!name || (fn > 11 && fn < 101)) return VALUE;
      const skip = { hidden: fn > 100, totals: true, errors: false };
      return callNamed(name, [column(keptValues(refs as RefValue[], ctx, skip))], ctx);
    },
  },
  {
    name: 'AGGREGATE',
    minArgs: 3,
    maxArgs: 255,
    args: ['value', 'value', 'any'],
    call: ([fnArg, optionsArg, ...rest], ctx) => {
      const fn = integerArg(fnArg);
      if (isCellError(fn)) return fn;
      const options = optionsArg === undefined || optionsArg === null ? 0 : integerArg(optionsArg);
      if (isCellError(options)) return options;
      const name = AGGREGATE_FUNCTIONS[fn - 1];
      if (!name || options < 0 || options > 7) return VALUE;
      const skip = { hidden: options % 2 === 1, totals: options < 4, errors: (options & 2) !== 0 };
      if (fn <= 13) {
        if (!rest.every((arg) => arg instanceof RefValue)) return VALUE;
        return callNamed(name, [column(keptValues(rest, ctx, skip))], ctx);
      }
      const [array, kArg] = rest;
      if (kArg === undefined || rest.length > 2) return VALUE;
      let values: Scalar[];
      if (array instanceof RefValue) values = keptValues([array], ctx, skip);
      else if (array instanceof ArrayValue)
        values = skip.errors ? array.data.filter((value) => !isCellError(value)) : array.data;
      else values = [array as Scalar];
      const data = column(values);
      const k = operandOf(kArg as Value, ctx);
      if (!isMatrix(k)) return callNamed(name, [data, k], ctx);
      return ArrayValue.build(k.rows, k.cols, (r, c) => {
        const result = callNamed(name, [data, k.get(r, c)], ctx);
        return result instanceof ArrayValue || result instanceof RefValue ? NUM : result;
      });
    },
  },
]);
