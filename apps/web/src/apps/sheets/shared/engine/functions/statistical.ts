import { cellError, isCellError } from '../../model/values';
import { ArrayValue, RefValue, type Area } from '../calcValues';
import { checkNumber } from '../coerce';

import { collectNumbers, forEachNumber, scalarArg, type NumberRules } from './args';
import { countMatches, parseCriteria, sizedLike, type Condition } from './criteria';
import { registerFunctions, type Arg, type CallContext, type FunctionDef } from './registry';
import { forEachMatchingNumber, ifsConditions, mean } from './statCore';

/** Statistical functions. */

const VALUE = cellError('#VALUE!');
const DIV0 = cellError('#DIV/0!');

/** How the `A` functions (AVERAGEA, MAXA, MINA) read ranges: logicals as 1 and 0, text as 0. */
const A_RULES: NumberRules = { logicalsInRanges: true, textInRanges: true };

function extreme(
  args: readonly Arg[],
  ctx: CallContext,
  pick: (a: number, b: number) => number,
  rules?: NumberRules,
) {
  let result: number | undefined;
  const error = forEachNumber(
    args,
    ctx,
    (n) => {
      result = result === undefined ? n : pick(result, n);
    },
    rules,
  );
  return error ?? result ?? 0;
}

/** The mean of the numbers in `target` where every condition holds; #DIV/0! for none. */
function averageMatches(ctx: CallContext, conditions: readonly Condition[], target: Area) {
  let total = 0;
  let count = 0;
  const error = forEachMatchingNumber(ctx, conditions, target, (n) => {
    total += n;
    count++;
  });
  return error ?? (count === 0 ? DIV0 : checkNumber(total / count));
}

/** MAXIFS or MINIFS: the extreme number where every condition holds, 0 for none. */
function extremeIfs(name: string, pick: (a: number, b: number) => number): FunctionDef {
  return {
    name,
    minArgs: 3,
    maxArgs: 255,
    args: ['ref', 'ref', 'value'],
    repeat: 2,
    call: (args, ctx) => {
      const target = (args[0] as RefValue).area;
      if (!target) return VALUE;
      const conditions = ifsConditions(args, 1, target);
      if (isCellError(conditions)) return conditions;
      let result: number | undefined;
      const error = forEachMatchingNumber(ctx, conditions, target, (n) => {
        result = result === undefined ? n : pick(result, n);
      });
      return error ?? result ?? 0;
    },
  };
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
  {
    name: 'COUNTIFS',
    minArgs: 2,
    maxArgs: 254,
    args: ['ref', 'value'],
    repeat: 2,
    call: (args, ctx) => {
      const conditions = ifsConditions(args, 0);
      return isCellError(conditions) ? conditions : countMatches(ctx, conditions);
    },
  },
  {
    name: 'COUNTBLANK',
    minArgs: 1,
    maxArgs: 1,
    args: ['ref'],
    call: ([range], ctx) => {
      const ref = range as RefValue;
      const area = ref.area;
      if (!area || ref.areas.length !== 1) return VALUE;
      let filled = 0;
      ctx.forEachValue(ref, (value) => {
        if (value !== '') filled++;
      });
      return (area.bottom - area.top + 1) * (area.right - area.left + 1) - filled;
    },
  },
  {
    name: 'AVERAGEA',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const numbers = collectNumbers(args, ctx, A_RULES);
      if (isCellError(numbers)) return numbers;
      return numbers.length === 0 ? DIV0 : checkNumber(mean(numbers));
    },
  },
  {
    name: 'MINA',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => extreme(args, ctx, Math.min, A_RULES),
  },
  {
    name: 'MAXA',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => extreme(args, ctx, Math.max, A_RULES),
  },
  {
    name: 'AVERAGEIF',
    minArgs: 2,
    maxArgs: 3,
    args: ['ref', 'value', 'ref'],
    call: ([range, criteria, averageRange], ctx) => {
      const area = (range as RefValue).area;
      const target = averageRange === undefined ? area : (averageRange as RefValue).area;
      if (!area || !target) return VALUE;
      const conditions = [{ area, criteria: parseCriteria(scalarArg(criteria)) }];
      return averageMatches(ctx, conditions, sizedLike(target, area));
    },
  },
  {
    name: 'AVERAGEIFS',
    minArgs: 3,
    maxArgs: 255,
    args: ['ref', 'ref', 'value'],
    repeat: 2,
    call: (args, ctx) => {
      const target = (args[0] as RefValue).area;
      if (!target) return VALUE;
      const conditions = ifsConditions(args, 1, target);
      return isCellError(conditions) ? conditions : averageMatches(ctx, conditions, target);
    },
  },
  extremeIfs('MAXIFS', Math.max),
  extremeIfs('MINIFS', Math.min),
]);
