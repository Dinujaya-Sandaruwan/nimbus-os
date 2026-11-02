import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Lazy, type Scalar, type Value } from '../calcValues';

import { optionalIntegerArg } from './args';
import { searchMatrix, vectorOf, xIndex, xModes, type LookupVector } from './lookupMatch';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** XLOOKUP and XMATCH, Excel's modern lookups. */

const VALUE = cellError('#VALUE!');
const NA = cellError('#N/A');

interface Search {
  vector: LookupVector;
  /** Whether the lookup array is a column (so XLOOKUP returns rows). */
  down: boolean;
  /** The position found, or -1. */
  at: number;
}

/** Searches a one-row or one-column lookup array with XLOOKUP's modes. */
function search(
  target: Scalar,
  arrayArg: Arg | undefined,
  matchArg: Arg | undefined,
  searchArg: Arg | undefined,
  ctx: CallContext,
): Search | CellError {
  const arrayValue = (arrayArg ?? null) as Value;
  if (isCellError(arrayValue)) return arrayValue;
  const array = searchMatrix(arrayValue, ctx);
  if (isCellError(array)) return array;
  const matchMode = optionalIntegerArg(matchArg, 0);
  if (isCellError(matchMode)) return matchMode;
  const searchMode = optionalIntegerArg(searchArg, 1);
  if (isCellError(searchMode)) return searchMode;
  const modes = xModes(matchMode, searchMode);
  if (isCellError(modes)) return modes;
  const vector = vectorOf(array);
  if (!vector) return VALUE;
  const at = xIndex(vector, target, modes.match, modes.search);
  return { vector, down: array.cols === 1 && array.rows > 1, at };
}

/**
 * Row (`down`) or column `at` of the return array: a reference when it is
 * one. A one-cell lookup array lines up with a one-row return array by rows.
 */
function slice(result: Value, ctx: CallContext, down: boolean, length: number, at: number): Value {
  if (isCellError(result)) return result;
  const area = result instanceof RefValue ? result.area : undefined;
  if (result instanceof RefValue && !area) return VALUE;
  const matrix = area ? undefined : ctx.matrix(result);
  if (isCellError(matrix)) return matrix;
  const rows = area ? area.bottom - area.top + 1 : (matrix?.rows ?? 0);
  const cols = area ? area.right - area.left + 1 : (matrix?.cols ?? 0);
  const byRows = length === 1 ? rows === 1 : down;
  if ((byRows ? rows : cols) !== length) return VALUE;
  if (area)
    return new RefValue([
      byRows
        ? { ...area, top: area.top + at, bottom: area.top + at }
        : { ...area, left: area.left + at, right: area.left + at },
    ]);
  if (!matrix) return VALUE;
  const out = byRows
    ? ArrayValue.build(1, cols, (_r, c) => matrix.get(at, c))
    : ArrayValue.build(rows, 1, (r) => matrix.get(r, at));
  return out.rows === 1 && out.cols === 1 ? out.get(0, 0) : out;
}

registerFunctions([
  {
    name: 'XLOOKUP',
    minArgs: 3,
    maxArgs: 6,
    args: ['value', 'any', 'any', 'lazy', 'value', 'value'],
    call: (args, ctx) => {
      const [target, arrayArg, resultArg, notFound, matchArg, searchArg] = args;
      const found = search(target as Scalar, arrayArg, matchArg, searchArg, ctx);
      if (isCellError(found)) return found;
      const result = (resultArg ?? null) as Value;
      if (found.at < 0) {
        const fallback = notFound as Lazy | undefined;
        if (isCellError(result)) return result;
        return fallback && fallback.node.type !== 'missing' ? fallback.value() : NA;
      }
      return slice(result, ctx, found.down, found.vector.length, found.at);
    },
  },
  {
    name: 'XMATCH',
    minArgs: 2,
    maxArgs: 4,
    args: ['value', 'any', 'value', 'value'],
    call: (args, ctx) => {
      const [target, arrayArg, matchArg, searchArg] = args;
      const found = search(target as Scalar, arrayArg, matchArg, searchArg, ctx);
      if (isCellError(found)) return found;
      return found.at < 0 ? NA : found.at + 1;
    },
  },
]);
