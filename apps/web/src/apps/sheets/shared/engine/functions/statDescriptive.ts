import { isCellError, type CellError } from '../../model/values';
import { ArrayValue, type RefValue } from '../calcValues';
import { checkNumber, numbersEqual } from '../coerce';

import {
  collectNumbers,
  integerArg,
  numberArg,
  optionalIntegerArg,
  type NumberRules,
} from './args';
import { DIV0, NA, NUM, numberFunction, to15 } from './numberFunctions';
import { registerFunctions, type Arg, type CallContext, type FunctionDef } from './registry';
import { ascending, interpolateAt, mean, pairedNumbers, sumSquares, variance } from './statCore';

/**
 * Statistical: measures of a list of numbers (median, mode, percentiles,
 * ranks, spread and shape) and FREQUENCY and PROB.
 */

/** How the `A` functions (STDEVA, VARPA...) read ranges: logicals as 1 and 0, text as 0. */
const A_RULES: NumberRules = { logicalsInRanges: true, textInRanges: true };

type Numbers = number[] | CellError;

/** A function of the numbers in all its arguments. */
function listFunction(
  name: string,
  fn: (xs: number[]) => number | CellError,
  rules?: NumberRules,
): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const xs = collectNumbers(args, ctx, rules);
      if (isCellError(xs)) return xs;
      const result = fn(xs);
      return isCellError(result) ? result : checkNumber(result);
    },
  };
}

/** A function of the numbers in its first argument and of further single numbers. */
function arrayFunction(
  name: string,
  minArgs: number,
  maxArgs: number,
  fn: (xs: number[], args: readonly Arg[]) => number | CellError,
): FunctionDef {
  return {
    name,
    minArgs,
    maxArgs,
    args: ['any', ...Array.from({ length: maxArgs - 1 }, () => 'value' as const)],
    call: (args, ctx) => {
      const xs = collectNumbers(args.slice(0, 1), ctx);
      if (isCellError(xs)) return xs;
      const result = fn(xs, args);
      return isCellError(result) ? result : checkNumber(result);
    },
  };
}

function median(xs: number[]): number | CellError {
  if (xs.length === 0) return NUM;
  return interpolateAt(ascending(xs), (xs.length - 1) / 2);
}

/** The numbers seen most often (at least twice), in order of first appearance. */
function modes(xs: readonly number[]): number[] {
  const counts = new Map<number, number>();
  for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
  let most = 1;
  for (const count of counts.values()) most = Math.max(most, count);
  if (most < 2) return [];
  return [...counts].filter(([, count]) => count === most).map(([x]) => x);
}

function stdev(sample: boolean) {
  return (xs: number[]) => {
    const v = variance(xs, sample);
    return Number.isNaN(v) ? DIV0 : Math.sqrt(v);
  };
}

function vari(sample: boolean) {
  return (xs: number[]) => {
    const v = variance(xs, sample);
    return Number.isNaN(v) ? DIV0 : v;
  };
}

/** The k-th largest or smallest; k rounds up and must be from 1 to the count. */
function kth(largest: boolean) {
  return (xs: number[], [, kArg]: readonly Arg[]) => {
    const k = numberArg(kArg);
    if (isCellError(k)) return k;
    const i = Math.ceil(to15(k));
    if (i < 1 || i > xs.length) return NUM;
    const sorted = ascending(xs);
    return sorted[largest ? sorted.length - i : i - 1] ?? NUM;
  };
}

function percentileInc(xs: number[], k: number): number | CellError {
  if (xs.length === 0 || k < 0 || k > 1) return NUM;
  return interpolateAt(ascending(xs), (xs.length - 1) * k);
}

function percentileExc(xs: number[], k: number): number | CellError {
  const n = xs.length;
  const position = (n + 1) * k - 1;
  if (n === 0 || k <= 0 || k >= 1 || position < 0 || position > n - 1) return NUM;
  return interpolateAt(ascending(xs), to15(position));
}

function percentile(exclusive: boolean) {
  return (xs: number[], [, kArg]: readonly Arg[]) => {
    const k = numberArg(kArg);
    if (isCellError(k)) return k;
    return exclusive ? percentileExc(xs, k) : percentileInc(xs, k);
  };
}

function quartile(exclusive: boolean) {
  return (xs: number[], [, quartArg]: readonly Arg[]) => {
    const q = integerArg(quartArg);
    if (isCellError(q)) return q;
    if (exclusive ? q < 1 || q > 3 : q < 0 || q > 4) return NUM;
    return exclusive ? percentileExc(xs, q / 4) : percentileInc(xs, q / 4);
  };
}

/**
 * x's place in the list as a fraction, interpolating between neighbours
 * and truncated (not rounded) to `significance` digits: PERCENTRANK.INC
 * spreads 0 to 1 over the list, PERCENTRANK.EXC 1/(n+1) to n/(n+1).
 */
function percentRank(exclusive: boolean) {
  return (xs: number[], [, xArg, sigArg]: readonly Arg[]) => {
    const x = numberArg(xArg);
    if (isCellError(x)) return x;
    const significance = optionalIntegerArg(sigArg, 3);
    if (isCellError(significance)) return significance;
    if (significance < 1) return NUM;
    const sorted = ascending(xs);
    const n = sorted.length;
    if (n === 0) return NUM;
    const first = sorted[0] ?? 0;
    const last = sorted[n - 1] ?? 0;
    if (x < first || x > last) return NA;
    let below = 0;
    while (below < n && (sorted[below] ?? 0) < x) below++;
    let position = below;
    if (sorted[below] !== x) {
      const low = sorted[below - 1] ?? 0;
      const high = sorted[below] ?? 0;
      position = below - 1 + (x - low) / (high - low);
    }
    let rank: number;
    if (exclusive) rank = (position + 1) / (n + 1);
    else rank = n === 1 ? 1 : position / (n - 1);
    const scale = 10 ** significance;
    return Math.floor(to15(rank * scale)) / scale;
  };
}

/** RANK.EQ (or RANK.AVG with `average`): where `number` falls among the numbers of `ref`. */
function rank(name: string, average: boolean): FunctionDef {
  return {
    name,
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'ref', 'value'],
    call: ([numberArg_, ref, orderArg], ctx) => {
      const x = numberArg(numberArg_);
      if (isCellError(x)) return x;
      const order = optionalIntegerArg(orderArg, 0);
      if (isCellError(order)) return order;
      const xs: number[] = [];
      ctx.forEachValue(ref as RefValue, (value) => {
        if (typeof value === 'number') xs.push(value);
      });
      let before = 0;
      let ties = 0;
      for (const y of xs) {
        if (numbersEqual(x, y)) ties++;
        else if (order === 0 ? y > x : y < x) before++;
      }
      if (ties === 0) return NA;
      return average ? before + (ties + 1) / 2 : before + 1;
    },
  };
}

function kurtosis(xs: number[]): number | CellError {
  const n = xs.length;
  const s = Math.sqrt(variance(xs, true));
  if (n < 4 || !(s > 0)) return DIV0;
  const m = mean(xs);
  let total = 0;
  for (const x of xs) total += ((x - m) / s) ** 4;
  return (
    ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * total -
    (3 * (n - 1) ** 2) / ((n - 2) * (n - 3))
  );
}

function skewness(population: boolean) {
  return (xs: number[]): number | CellError => {
    const n = xs.length;
    const s = Math.sqrt(variance(xs, !population));
    if (n < (population ? 1 : 3) || !(s > 0)) return DIV0;
    const m = mean(xs);
    let total = 0;
    for (const x of xs) total += ((x - m) / s) ** 3;
    return population ? total / n : (n / ((n - 1) * (n - 2))) * total;
  };
}

function geomean(xs: number[]): number | CellError {
  if (xs.length === 0 || xs.some((x) => x <= 0)) return NUM;
  let logs = 0;
  for (const x of xs) logs += Math.log(x);
  return Math.exp(logs / xs.length);
}

function harmean(xs: number[]): number | CellError {
  if (xs.length === 0 || xs.some((x) => x <= 0)) return NUM;
  let total = 0;
  for (const x of xs) total += 1 / x;
  return xs.length / total;
}

function avedev(xs: number[]): number | CellError {
  if (xs.length === 0) return NUM;
  const m = mean(xs);
  let total = 0;
  for (const x of xs) total += Math.abs(x - m);
  return total / xs.length;
}

function trimmean(xs: number[], [, percentArg]: readonly Arg[]): number | CellError {
  const percent = numberArg(percentArg);
  if (isCellError(percent)) return percent;
  if (xs.length === 0 || percent < 0 || percent >= 1) return NUM;
  const cut = Math.floor(to15((xs.length * percent) / 2));
  return mean(ascending(xs).slice(cut, xs.length - cut));
}

/** The numbers of an argument, references and arrays alike. */
function numbersOf(arg: Arg | undefined, ctx: CallContext): Numbers {
  return collectNumbers(arg === undefined ? [] : [arg], ctx);
}

registerFunctions([
  listFunction('MEDIAN', median),
  listFunction('MODE.SNGL', (xs) => modes(xs)[0] ?? NA),
  listFunction('MODE', (xs) => modes(xs)[0] ?? NA),
  {
    name: 'MODE.MULT',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const xs = collectNumbers(args, ctx);
      if (isCellError(xs)) return xs;
      const found = modes(xs);
      return found.length === 0 ? NA : ArrayValue.fromRows(found.map((x) => [x]));
    },
  },
  arrayFunction('LARGE', 2, 2, kth(true)),
  arrayFunction('SMALL', 2, 2, kth(false)),
  rank('RANK.EQ', false),
  rank('RANK', false),
  rank('RANK.AVG', true),
  arrayFunction('PERCENTILE.INC', 2, 2, percentile(false)),
  arrayFunction('PERCENTILE', 2, 2, percentile(false)),
  arrayFunction('PERCENTILE.EXC', 2, 2, percentile(true)),
  arrayFunction('QUARTILE.INC', 2, 2, quartile(false)),
  arrayFunction('QUARTILE', 2, 2, quartile(false)),
  arrayFunction('QUARTILE.EXC', 2, 2, quartile(true)),
  arrayFunction('PERCENTRANK.INC', 2, 3, percentRank(false)),
  arrayFunction('PERCENTRANK', 2, 3, percentRank(false)),
  arrayFunction('PERCENTRANK.EXC', 2, 3, percentRank(true)),
  listFunction('STDEV.S', stdev(true)),
  listFunction('STDEV', stdev(true)),
  listFunction('STDEV.P', stdev(false)),
  listFunction('STDEVP', stdev(false)),
  listFunction('STDEVA', stdev(true), A_RULES),
  listFunction('STDEVPA', stdev(false), A_RULES),
  listFunction('VAR.S', vari(true)),
  listFunction('VAR', vari(true)),
  listFunction('VAR.P', vari(false)),
  listFunction('VARP', vari(false)),
  listFunction('VARA', vari(true), A_RULES),
  listFunction('VARPA', vari(false), A_RULES),
  listFunction('AVEDEV', avedev),
  listFunction('DEVSQ', (xs) => (xs.length === 0 ? NUM : sumSquares(xs))),
  listFunction('GEOMEAN', geomean),
  listFunction('HARMEAN', harmean),
  arrayFunction('TRIMMEAN', 2, 2, trimmean),
  listFunction('KURT', kurtosis),
  listFunction('SKEW', skewness(false)),
  listFunction('SKEW.P', skewness(true)),
  numberFunction('STANDARDIZE', 3, 3, ([x = 0, m = 0, sd = 0]) => (sd <= 0 ? NUM : (x - m) / sd)),
  {
    name: 'FREQUENCY',
    minArgs: 2,
    maxArgs: 2,
    args: ['any', 'any'],
    call: ([data, bins], ctx) => {
      const xs = numbersOf(data, ctx);
      if (isCellError(xs)) return xs;
      const edges = numbersOf(bins, ctx);
      if (isCellError(edges)) return edges;
      // Each value counts in the first bin (by size, then position) at or above it.
      const order = edges
        .map((edge, i) => ({ edge, i }))
        .sort((a, b) => a.edge - b.edge || a.i - b.i);
      const counts = Array.from({ length: edges.length + 1 }, () => 0);
      for (const x of xs) {
        const bin = order.find(({ edge }) => x <= edge);
        const i = bin ? bin.i : edges.length;
        counts[i] = (counts[i] ?? 0) + 1;
      }
      return ArrayValue.fromRows(counts.map((count) => [count]));
    },
  },
  {
    name: 'PROB',
    minArgs: 3,
    maxArgs: 4,
    args: ['any', 'any', 'value', 'value'],
    call: ([xRange, probRange, lowerArg, upperArg], ctx) => {
      const pairs = pairedNumbers(xRange, probRange, ctx);
      if (isCellError(pairs)) return pairs;
      const lower = numberArg(lowerArg);
      if (isCellError(lower)) return lower;
      const upper = upperArg === undefined || upperArg === null ? lower : numberArg(upperArg);
      if (isCellError(upper)) return upper;
      let total = 0;
      let inRange = 0;
      for (let i = 0; i < pairs.xs.length; i++) {
        const x = pairs.xs[i] ?? 0;
        const p = pairs.ys[i] ?? 0;
        if (p <= 0 || p > 1) return NUM;
        total += p;
        if (x >= lower && x <= upper) inRange += p;
      }
      if (Math.abs(total - 1) > 1e-10) return NUM;
      return checkNumber(inRange);
    },
  },
]);
