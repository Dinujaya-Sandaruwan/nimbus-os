import { cellError } from '../../model/values';
import { ArrayValue, RefValue } from '../calcValues';
import { checkNumber } from '../coerce';

import { forEachNumber, scalarArg } from './args';
import { countMatches, parseCriteria } from './criteria';
import { registerFunctions, type Arg, type CallContext } from './registry';

/** Statistical functions. */

const VALUE = cellError('#VALUE!');
const DIV0 = cellError('#DIV/0!');

function extreme(args: readonly Arg[], ctx: CallContext, pick: (a: number, b: number) => number) {
  let result: number | undefined;
  const error = forEachNumber(args, ctx, (n) => {
    result = result === undefined ? n : pick(result, n);
  });
  return error ?? result ?? 0;
}

registerFunctions([
  {
    name: 'AVERAGE',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let total = 0;
      let count = 0;
      const error = forEachNumber(args, ctx, (n) => {
        total += n;
        count++;
      });
      return error ?? (count === 0 ? DIV0 : checkNumber(total / count));
    },
  },
  {
    name: 'MIN',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => extreme(args, ctx, Math.min),
  },
  {
    name: 'MAX',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => extreme(args, ctx, Math.max),
  },
  {
    name: 'COUNT',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let count = 0;
      forEachNumber(args, ctx, () => count++, { strictDirect: false, ignoreErrors: true });
      return count;
    },
  },
  {
    name: 'COUNTA',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let count = 0;
      for (const arg of args) {
        if (arg instanceof RefValue) ctx.forEachValue(arg, () => count++);
        else if (arg instanceof ArrayValue) {
          for (const value of arg.data) if (value !== null) count++;
        } else count++;
      }
      return count;
    },
  },
  {
    name: 'COUNTIF',
    minArgs: 2,
    maxArgs: 2,
    args: ['ref', 'value'],
    call: ([range, criteria], ctx) => {
      const area = (range as RefValue).area;
      if (!area) return VALUE;
      return countMatches(ctx, [{ area, criteria: parseCriteria(scalarArg(criteria)) }]);
    },
  },
]);
