import { cellError, isCellError, type ErrorCode } from '../../model/values';
import { ArrayValue, LambdaValue, RefValue, type Scalar, type Value } from '../calcValues';
import { toNumber } from '../coerce';

import { scalarArg } from './args';
import { registerFunctions, type CallContext, type FunctionDef } from './registry';

/**
 * Information functions: what kind of value something is (the IS
 * functions, TYPE, ERROR.TYPE), N and NA.
 */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');

/** ERROR.TYPE's number for each error. */
const ERROR_NUMBERS: Record<ErrorCode, number> = {
  '#NULL!': 1,
  '#DIV/0!': 2,
  '#VALUE!': 3,
  '#REF!': 4,
  '#NAME?': 5,
  '#NUM!': 6,
  '#N/A': 7,
  '#GETTING_DATA': 8,
  '#SPILL!': 9,
  '#CALC!': 14,
};

/** An IS function: tests each value, errors included, and spills over arrays. */
function isFunction(name: string, test: (value: Scalar) => boolean): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['valueOrError'],
    call: ([arg]) => test(scalarArg(arg)),
  };
}

/**
 * ISEVEN and ISODD: the number truncated; text that reads as a number
 * counts, logicals are #VALUE! (they come from the Analysis ToolPak).
 */
function parity(name: string, odd: boolean): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const value = scalarArg(arg);
      if (typeof value === 'boolean') return VALUE;
      const n = toNumber(value);
      if (isCellError(n)) return n;
      return Math.abs(Math.trunc(n) % 2) === (odd ? 1 : 0);
    },
  };
}

/**
 * TYPE's number for a value: 1 number (or blank), 2 text, 4 logical,
 * 16 error, 64 array or range of several cells, 128 LAMBDA.
 */
function typeOf(value: Value, ctx: CallContext): number {
  if (value instanceof LambdaValue) return 128;
  if (value instanceof ArrayValue) return 64;
  if (value instanceof RefValue) {
    const area = value.area;
    if (!value.isCell || !area) return 64;
    return typeOf(ctx.cellValue(area.sheetId, area.top, area.left), ctx);
  }
  if (isCellError(value)) return 16;
  switch (typeof value) {
    case 'string':
      return 2;
    case 'boolean':
      return 4;
    default:
      return 1;
  }
}

registerFunctions([
  isFunction('ISBLANK', (v) => v === null),
  isFunction('ISNUMBER', (v) => typeof v === 'number'),
  isFunction('ISTEXT', (v) => typeof v === 'string'),
  isFunction('ISNONTEXT', (v) => typeof v !== 'string'),
  isFunction('ISLOGICAL', (v) => typeof v === 'boolean'),
  isFunction('ISERROR', (v) => isCellError(v)),
  isFunction('ISERR', (v) => isCellError(v) && v.error !== '#N/A'),
  isFunction('ISNA', (v) => isCellError(v) && v.error === '#N/A'),
  parity('ISEVEN', false),
  parity('ISODD', true),
  {
    name: 'ISREF',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([arg]) => arg instanceof RefValue,
  },
  {
    name: 'N',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const value = scalarArg(arg);
      if (typeof value === 'number' || isCellError(value)) return value;
      return value === true ? 1 : 0;
    },
  },
  {
    name: 'NA',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    call: () => NA,
  },
  {
    name: 'TYPE',
    minArgs: 1,
    maxArgs: 1,
    args: ['any'],
    call: ([arg], ctx) => typeOf((arg ?? null) as Value, ctx),
  },
  {
    name: 'ERROR.TYPE',
    minArgs: 1,
    maxArgs: 1,
    args: ['valueOrError'],
    call: ([arg]) => {
      const value = scalarArg(arg);
      return isCellError(value) ? ERROR_NUMBERS[value.error] : NA;
    },
  },
]);
