import { cellError, isCellError } from '../../model/values';
import { ArrayValue, RefValue, type Area, type Value } from '../calcValues';

import { optionalIntegerArg } from './args';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** Lookup & Reference functions. */

const VALUE = cellError('#VALUE!');
const REF = cellError('#REF!');

/** The area ROW and COLUMN look at: the argument's, or the formula's own cell. */
function areaOf(args: readonly Arg[], ctx: CallContext): Area | undefined {
  const [ref] = args;
  if (ref === undefined || ref === null)
    return { sheetId: ctx.sheetId, top: ctx.row, left: ctx.col, bottom: ctx.row, right: ctx.col };
  return (ref as RefValue).area;
}

/**
 * INDEX: the cell at a row and column of a range (a reference, so
 * `A1:INDEX(...)` works) or the element of an array. Row or column 0 means
 * the whole column or row; a one-row range takes its row argument as the
 * column.
 */
function index(args: readonly Arg[], ctx: CallContext): Value {
  const [source, rowArg, colArg, areaArg] = args;
  let row = optionalIntegerArg(rowArg, 0);
  if (isCellError(row)) return row;
  let col = optionalIntegerArg(colArg, 0);
  if (isCellError(col)) return col;
  const areaNum = optionalIntegerArg(areaArg, 1);
  if (isCellError(areaNum)) return areaNum;
  if (row < 0 || col < 0 || areaNum < 1) return VALUE;

  if (source instanceof RefValue) {
    const area = source.areas[areaNum - 1];
    if (!area) return REF;
    const rows = area.bottom - area.top + 1;
    const cols = area.right - area.left + 1;
    if (colArg === undefined && rows === 1 && cols > 1) [row, col] = [1, row];
    if (row > rows || col > cols) return REF;
    return new RefValue([
      {
        sheetId: area.sheetId,
        top: row === 0 ? area.top : area.top + row - 1,
        bottom: row === 0 ? area.bottom : area.top + row - 1,
        left: col === 0 ? area.left : area.left + col - 1,
        right: col === 0 ? area.right : area.left + col - 1,
      },
    ]);
  }
  const matrix = ctx.matrix((source ?? null) as Value);
  if (isCellError(matrix)) return matrix;
  if (areaNum !== 1) return REF;
  if (colArg === undefined && matrix.rows === 1) [row, col] = [1, row];
  if (row > matrix.rows || col > matrix.cols) return REF;
  if (row > 0 && col > 0) return matrix.get(row - 1, col - 1);
  if (row > 0) return ArrayValue.build(1, matrix.cols, (_r, c) => matrix.get(row - 1, c));
  if (col > 0) return ArrayValue.build(matrix.rows, 1, (r) => matrix.get(r, col - 1));
  return ArrayValue.from(matrix);
}

registerFunctions([
  {
    name: 'ROW',
    minArgs: 0,
    maxArgs: 1,
    args: ['ref'],
    call: (args, ctx) => {
      const area = areaOf(args, ctx);
      if (!area) return VALUE;
      const { top, bottom } = area;
      return top === bottom ? top + 1 : ArrayValue.build(bottom - top + 1, 1, (r) => top + r + 1);
    },
  },
  {
    name: 'COLUMN',
    minArgs: 0,
    maxArgs: 1,
    args: ['ref'],
    call: (args, ctx) => {
      const area = areaOf(args, ctx);
      if (!area) return VALUE;
      const { left, right } = area;
      return left === right
        ? left + 1
        : ArrayValue.build(1, right - left + 1, (_r, c) => left + c + 1);
    },
  },
  {
    name: 'INDEX',
    minArgs: 2,
    maxArgs: 4,
    args: ['any', 'value', 'value', 'value'],
    call: index,
  },
]);
