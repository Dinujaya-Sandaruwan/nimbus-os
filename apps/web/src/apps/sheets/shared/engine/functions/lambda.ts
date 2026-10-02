import { cellError, isCellError, type CellError } from '../../model/values';
import {
  ArrayValue,
  LambdaValue,
  MAX_ARRAY_CELLS,
  RefValue,
  type Lazy,
  type Scalar,
  type Value,
} from '../calcValues';

import { integerArg } from './args';
import { registerFunctions, type Arg, type CallContext } from './registry';

/**
 * LAMBDA and the functions that call LAMBDAs.
 *
 * LAMBDA(x, y, body) gives a LambdaValue (see calcValues.ts): the body
 * unevaluated, its parameter names and the LET names in force. It is
 * called by the evaluator when `(...)` follows it (`=LAMBDA(x,x+1)(2)`) or
 * its name (a LET variable, a parameter, or a defined name such as
 * `=TOCELSIUS(A1)`), and by functions here through `ctx.callLambda`.
 */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');

/** Excel's limit on a LAMBDA's parameters. */
const MAX_PARAMS = 253;

/**
 * A parameter name: Excel's rules for names, except that periods aren't
 * allowed and the single letters R and C are (`LAMBDA(r,c,r*c)`). The
 * lexer has already told names from references and logicals.
 */
const PARAM = /^[A-Za-z_\\¡-￿][\w\\?¡-￿]{0,254}$/;

const CALC = cellError('#CALC!');
const NUM = cellError('#NUM!');

/** The LAMBDA argument of MAP and friends: #VALUE! for anything else or the wrong parameter count. */
function lambdaArg(arg: Arg | undefined, params: number): LambdaValue | CellError {
  if (!(arg instanceof LambdaValue)) return isCellError(arg) ? arg : VALUE;
  return arg.params.length === params ? arg : VALUE;
}

/**
 * What a LAMBDA called per element gives, as one value: a nested array or
 * a range of several cells is #CALC!, as Excel has no arrays of arrays.
 */
function oneValue(value: Value, ctx: CallContext): Scalar {
  if (value instanceof RefValue) {
    const area = value.area;
    if (!value.isCell || !area) return CALC;
    return ctx.cellValue(area.sheetId, area.top, area.left);
  }
  if (value instanceof ArrayValue)
    return value.rows === 1 && value.cols === 1 && !(value instanceof LambdaValue)
      ? value.get(0, 0)
      : CALC;
  return value;
}

/** An argument read by position: a range's cells are passed as one-cell references. */
interface Source {
  rows: number;
  cols: number;
  at(row: number, col: number): Value;
  /** One row or column, as a reference for a range. */
  slice(index: number, byRow: boolean): Value;
}

function sourceOf(value: Value, ctx: CallContext): Source | CellError {
  if (value instanceof RefValue) {
    const area = value.area;
    if (!area) return VALUE;
    const { sheetId, top, left, bottom, right } = area;
    return {
      rows: bottom - top + 1,
      cols: right - left + 1,
      at: (r, c) => RefValue.cell(sheetId, top + r, left + c),
      slice: (i, byRow) =>
        new RefValue([
          byRow
            ? { sheetId, top: top + i, bottom: top + i, left, right }
            : { sheetId, top, bottom, left: left + i, right: left + i },
        ]),
    };
  }
  const matrix = ctx.matrix(value);
  if (isCellError(matrix)) return matrix;
  const array = ArrayValue.from(matrix);
  return {
    rows: array.rows,
    cols: array.cols,
    at: (r, c) => array.get(r, c),
    slice: (i, byRow) =>
      byRow
        ? ArrayValue.build(1, array.cols, (_r, c) => array.get(i, c))
        : ArrayValue.build(array.rows, 1, (r) => array.get(r, i)),
  };
}

/** The sources of `args`, or the first error reading them. */
function sourcesOf(args: readonly Arg[], ctx: CallContext): Source[] | CellError {
  const sources: Source[] = [];
  for (const arg of args) {
    const source = sourceOf(arg as Value, ctx);
    if (isCellError(source)) return source;
    sources.push(source);
  }
  return sources;
}

/**
 * MAP: the LAMBDA called with the elements at each position of the arrays.
 * A single value goes with every position; where an array falls short of
 * the largest, the element is #N/A.
 */
function map(args: readonly Arg[], ctx: CallContext): Value {
  const lambda = lambdaArg(args[args.length - 1], args.length - 1);
  if (isCellError(lambda)) return lambda;
  const sources = sourcesOf(args.slice(0, -1), ctx);
  if (isCellError(sources)) return sources;
  const rows = Math.max(...sources.map((s) => s.rows));
  const cols = Math.max(...sources.map((s) => s.cols));
  if (rows * cols > MAX_ARRAY_CELLS) return NUM;
  return ArrayValue.build(rows, cols, (r, c) => {
    const elements = sources.map((s): Value => {
      if (s.rows === 1 && s.cols === 1) return s.at(0, 0);
      return r < s.rows && c < s.cols ? s.at(r, c) : NA;
    });
    return oneValue(ctx.callLambda(lambda, elements), ctx);
  });
}

/**
 * REDUCE and SCAN: the LAMBDA called with an accumulator, starting at the
 * initial value, and each element in turn, row by row. REDUCE gives the
 * last accumulator; SCAN an array of every one.
 */
function accumulate(args: readonly Arg[], ctx: CallContext, scan: boolean): Value {
  const lambda = lambdaArg(args[2], 2);
  if (isCellError(lambda)) return lambda;
  const source = sourceOf(args[1] as Value, ctx);
  if (isCellError(source)) return source;
  let acc = args[0] as Value;
  const steps: Scalar[] = [];
  for (let r = 0; r < source.rows; r++)
    for (let c = 0; c < source.cols; c++) {
      acc = ctx.callLambda(lambda, [acc, source.at(r, c)]);
      if (scan) steps.push(oneValue(acc, ctx));
    }
  return scan ? new ArrayValue(source.rows, source.cols, steps) : acc;
}

/** BYROW and BYCOL: the LAMBDA called with each row or column, one value each. */
function byLine(args: readonly Arg[], ctx: CallContext, byRow: boolean): Value {
  const lambda = lambdaArg(args[1], 1);
  if (isCellError(lambda)) return lambda;
  const source = sourceOf(args[0] as Value, ctx);
  if (isCellError(source)) return source;
  const count = byRow ? source.rows : source.cols;
  const results: Scalar[] = [];
  for (let i = 0; i < count; i++)
    results.push(oneValue(ctx.callLambda(lambda, [source.slice(i, byRow)]), ctx));
  return byRow ? new ArrayValue(count, 1, results) : new ArrayValue(1, count, results);
}

/** MAKEARRAY: a rows-by-cols array of the LAMBDA called with each 1-based row and column. */
function makeArray(args: readonly Arg[], ctx: CallContext): Value {
  const rows = integerArg(args[0]);
  if (isCellError(rows)) return rows;
  const cols = integerArg(args[1]);
  if (isCellError(cols)) return cols;
  const lambda = lambdaArg(args[2], 2);
  if (isCellError(lambda)) return lambda;
  if (rows < 1 || cols < 1) return VALUE;
  if (rows * cols > MAX_ARRAY_CELLS) return NUM;
  return ArrayValue.build(rows, cols, (r, c) =>
    oneValue(ctx.callLambda(lambda, [r + 1, c + 1]), ctx),
  );
}

registerFunctions([
  {
    name: 'LAMBDA',
    minArgs: 1,
    maxArgs: MAX_PARAMS + 1,
    args: ['lazy'],
    call: (args, ctx) => {
      const nodes = (args as Lazy[]).map((arg) => arg.node);
      const body = nodes[nodes.length - 1];
      if (!body || body.type === 'missing') return VALUE;
      const params: string[] = [];
      for (const node of nodes.slice(0, -1)) {
        if (node.type !== 'name' || node.sheet !== undefined || !PARAM.test(node.name))
          return VALUE;
        const param = node.name.toUpperCase();
        if (params.includes(param)) return VALUE;
        params.push(param);
      }
      return new LambdaValue(params, body, ctx.names);
    },
  },
  {
    name: 'ISOMITTED',
    minArgs: 1,
    maxArgs: 1,
    args: ['lazy'],
    call: ([arg], ctx) => {
      const node = (arg as Lazy).node;
      return node.type === 'name' && ctx.omitted?.has(node.name.toUpperCase()) === true;
    },
  },
  {
    name: 'MAP',
    minArgs: 2,
    maxArgs: 254,
    args: ['any'],
    call: map,
  },
  {
    name: 'REDUCE',
    minArgs: 3,
    maxArgs: 3,
    args: ['any', 'any', 'any'],
    call: (args, ctx) => accumulate(args, ctx, false),
  },
  {
    name: 'SCAN',
    minArgs: 3,
    maxArgs: 3,
    args: ['any', 'any', 'any'],
    call: (args, ctx) => accumulate(args, ctx, true),
  },
  {
    name: 'BYROW',
    minArgs: 2,
    maxArgs: 2,
    args: ['any', 'any'],
    call: (args, ctx) => byLine(args, ctx, true),
  },
  {
    name: 'BYCOL',
    minArgs: 2,
    maxArgs: 2,
    args: ['any', 'any'],
    call: (args, ctx) => byLine(args, ctx, false),
  },
  {
    name: 'MAKEARRAY',
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'value', 'any'],
    call: makeArray,
  },
]);
