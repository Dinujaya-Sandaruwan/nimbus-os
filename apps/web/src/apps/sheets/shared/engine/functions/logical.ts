import { cellError, isCellError, type CellError } from '../../model/values';
import { isValidName } from '../../model/workbook';
import {
  ArrayValue,
  broadcastAt,
  broadcastShape,
  RefValue,
  type Lazy,
  type Matrix,
  type Scalar,
  type Value,
} from '../calcValues';
import { compareValues, toBool } from '../coerce';

import { isMatrix, operandOf, scalarArg } from './args';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** Logical functions. */

const VALUE = cellError('#VALUE!');
const NAME = cellError('#NAME?');
const NA = cellError('#N/A');

function at(value: Scalar | Matrix, row: number, col: number): Scalar {
  return isMatrix(value) ? broadcastAt(value, row, col) : value;
}

/** IF over an array of conditions: both branches are calculated and picked from per element. */
function ifArray(conditions: Matrix, yes: Lazy, no: Lazy | undefined, ctx: CallContext): Value {
  const yesValue = operandOf(yes.value(), ctx);
  const noValue = no ? operandOf(no.value(), ctx) : false;
  const shapes = [conditions, yesValue, noValue].filter(isMatrix);
  const { rows, cols } = broadcastShape(shapes);
  return ArrayValue.build(rows, cols, (r, c) => {
    const condition = toBool(broadcastAt(conditions, r, c));
    if (isCellError(condition)) return condition;
    return condition ? at(yesValue, r, c) : at(noValue, r, c);
  });
}

/** Folds the logicals in AND/OR's arguments; text and blanks in ranges are skipped. */
function foldLogicals(
  args: readonly Arg[],
  ctx: CallContext,
  fold: (acc: boolean, value: boolean) => boolean,
  start: boolean,
): Scalar {
  let result = start;
  let seen = false;
  let error: Scalar | undefined;
  const inRange = (value: Scalar): boolean => {
    if (typeof value === 'number' || typeof value === 'boolean') {
      result = fold(result, typeof value === 'number' ? value !== 0 : value);
      seen = true;
    } else if (isCellError(value)) {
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
      const value = toBool(scalarArg(arg));
      if (isCellError(value)) return value;
      result = fold(result, value);
      seen = true;
    }
    if (error !== undefined) return error;
  }
  return seen ? result : VALUE;
}

/** A lazy argument's value as one scalar or a matrix. */
function operandValue(lazy: Lazy | undefined, ctx: CallContext): Scalar | Matrix {
  return lazy ? operandOf(lazy.value(), ctx) : null;
}

/**
 * IFS: the value of the first true condition, #N/A when none is. Given an
 * array of conditions it works per element, as IF does.
 */
function ifs(args: readonly Arg[], ctx: CallContext): Value {
  if (args.length % 2 !== 0) return VALUE;
  const lazies = args as Lazy[];
  for (let i = 0; i < lazies.length; i += 2) {
    const condition = operandValue(lazies[i], ctx);
    if (isMatrix(condition)) return ifsArray(lazies, i, condition, ctx);
    const test = toBool(condition);
    if (isCellError(test)) return test;
    if (test) return lazies[i + 1]?.value() ?? NA;
  }
  return NA;
}

/** IFS from pair `from` on, once a condition is an array: every remaining pair is calculated. */
function ifsArray(lazies: readonly Lazy[], from: number, first: Matrix, ctx: CallContext): Value {
  const pairs: { condition: Scalar | Matrix; value: Scalar | Matrix }[] = [];
  for (let i = from; i < lazies.length; i += 2) {
    const condition = i === from ? first : operandValue(lazies[i], ctx);
    pairs.push({ condition, value: operandValue(lazies[i + 1], ctx) });
  }
  const shapes = pairs.flatMap(({ condition, value }) => [condition, value]).filter(isMatrix);
  const { rows, cols } = broadcastShape(shapes);
  return ArrayValue.build(rows, cols, (r, c) => {
    for (const pair of pairs) {
      const test = toBool(at(pair.condition, r, c));
      if (isCellError(test)) return test;
      if (test) return at(pair.value, r, c);
    }
    return NA;
  });
}

/** Whether SWITCH's expression matches a value: same type, text ignoring case. */
function switchMatches(expression: Scalar, value: Scalar): boolean {
  if (value === null) return expression === null || expression === 0 || expression === '';
  if (expression === null || typeof expression !== typeof value) return false;
  return (
    compareValues(expression as Exclude<Scalar, CellError>, value as Exclude<Scalar, CellError>) ===
    0
  );
}

/**
 * SWITCH: the result paired with the first value equal to the expression,
 * else the default, else #N/A. Values and results are calculated only as
 * they are reached.
 */
function switchOf(args: readonly Arg[], ctx: CallContext): Value {
  const expression = scalarArg(args[0]);
  const lazies = args.slice(1) as Lazy[];
  const pairs = Math.floor(lazies.length / 2);
  for (let i = 0; i < pairs; i++) {
    const value = operandValue(lazies[2 * i], ctx);
    if (isMatrix(value)) return VALUE;
    if (isCellError(value)) return value;
    if (switchMatches(expression, value)) return lazies[2 * i + 1]?.value() ?? NA;
  }
  return lazies.length % 2 === 1 ? (lazies[lazies.length - 1]?.value() ?? NA) : NA;
}

registerFunctions([
  {
    name: 'IF',
    minArgs: 2,
    maxArgs: 3,
    args: ['any', 'lazy', 'lazy'],
    call: (args, ctx) => {
      const [conditionArg, yes, no] = args as [Value, Lazy, Lazy | undefined];
      const condition = operandOf(conditionArg, ctx);
      if (isMatrix(condition)) return ifArray(condition, yes, no, ctx);
      const test = toBool(condition);
      if (isCellError(test)) return test;
      if (test) return yes.value();
      return no ? no.value() : false;
    },
  },
  {
    name: 'IFERROR',
    minArgs: 2,
    maxArgs: 2,
    args: ['valueOrError', 'lazy'],
    call: ([value, fallback]) =>
      isCellError(value) ? (fallback as Lazy).value() : (value as Scalar),
  },
  {
    name: 'AND',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => foldLogicals(args, ctx, (acc, value) => acc && value, true),
  },
  {
    name: 'OR',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => foldLogicals(args, ctx, (acc, value) => acc || value, false),
  },
  {
    name: 'XOR',
    minArgs: 1,
    maxArgs: 254,
    args: ['any'],
    call: (args, ctx) => foldLogicals(args, ctx, (acc, value) => acc !== value, false),
  },
  {
    name: 'IFS',
    minArgs: 2,
    maxArgs: 254,
    args: ['lazy'],
    call: ifs,
  },
  {
    name: 'SWITCH',
    minArgs: 3,
    maxArgs: 254,
    args: ['value', 'lazy'],
    call: switchOf,
  },
  {
    name: 'IFNA',
    minArgs: 2,
    maxArgs: 2,
    args: ['valueOrError', 'lazy'],
    call: ([value, fallback]) =>
      isCellError(value) && value.error === '#N/A' ? (fallback as Lazy).value() : (value as Scalar),
  },
  { name: 'TRUE', minArgs: 0, maxArgs: 0, args: [], call: () => true },
  { name: 'FALSE', minArgs: 0, maxArgs: 0, args: [], call: () => false },
  {
    name: 'NOT',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([value]) => {
      const test = toBool(scalarArg(value));
      return isCellError(test) ? test : !test;
    },
  },
  {
    name: 'LET',
    minArgs: 3,
    maxArgs: 253,
    args: ['lazy'],
    call: (args, ctx) => {
      if (args.length % 2 === 0) return VALUE;
      const lazies = args as Lazy[];
      const names = new Map(ctx.names);
      for (let i = 0; i + 1 < lazies.length; i += 2) {
        const nameNode = lazies[i]?.node;
        const valueNode = lazies[i + 1]?.node;
        if (nameNode?.type !== 'name' || nameNode.sheet !== undefined || !valueNode) return NAME;
        if (!isValidName(nameNode.name)) return NAME;
        const value = ctx.evaluate(valueNode, names);
        names.set(nameNode.name.toUpperCase(), value);
      }
      const body = lazies[lazies.length - 1]?.node;
      return body ? ctx.evaluate(body, names) : VALUE;
    },
  },
]);
