import { isCellError, type CellError } from '../../model/values';
import { checkNumber } from '../coerce';

import { collectNumbers, integerArg, numberArg } from './args';
import { fLeft, fRight, tRight } from './distributions';
import { DIV0, NA, NUM } from './numberFunctions';
import { registerFunctions, type Arg, type CallContext, type FunctionDef } from './registry';
import { forEachCell, matrixOf, mean, pairedNumbers, variance } from './statCore';
import { gammaQ, normalCdf } from './special';

/**
 * Statistical: hypothesis tests that give the probability of a result at
 * least as extreme as the data's: T.TEST, CHISQ.TEST, F.TEST and Z.TEST.
 */

function numbersOf(arg: Arg | undefined, ctx: CallContext): number[] | CellError {
  return collectNumbers(arg === undefined ? [] : [arg], ctx);
}

/** Student's t-test: paired (type 1), equal variances (2) or unequal (3, Welch). */
function tTest(args: readonly Arg[], ctx: CallContext): number | CellError {
  const tails = integerArg(args[2]);
  if (isCellError(tails)) return tails;
  const type = integerArg(args[3]);
  if (isCellError(type)) return type;
  if ((tails !== 1 && tails !== 2) || type < 1 || type > 3) return NUM;
  let t: number;
  let df: number;
  if (type === 1) {
    const pairs = pairedNumbers(args[0], args[1], ctx);
    if (isCellError(pairs)) return pairs;
    const d = pairs.xs.map((x, i) => x - (pairs.ys[i] ?? 0));
    const n = d.length;
    t = mean(d) / Math.sqrt(variance(d, true) / n);
    df = n - 1;
  } else {
    const xs = numbersOf(args[0], ctx);
    if (isCellError(xs)) return xs;
    const ys = numbersOf(args[1], ctx);
    if (isCellError(ys)) return ys;
    const n1 = xs.length;
    const n2 = ys.length;
    const v1 = variance(xs, true);
    const v2 = variance(ys, true);
    if (type === 2) {
      df = n1 + n2 - 2;
      const pooled = ((n1 - 1) * v1 + (n2 - 1) * v2) / df;
      t = (mean(xs) - mean(ys)) / Math.sqrt(pooled * (1 / n1 + 1 / n2));
    } else {
      const s1 = v1 / n1;
      const s2 = v2 / n2;
      t = (mean(xs) - mean(ys)) / Math.sqrt(s1 + s2);
      df = (s1 + s2) ** 2 / (s1 ** 2 / (n1 - 1) + s2 ** 2 / (n2 - 1));
    }
  }
  if (!Number.isFinite(t) || !(df > 0)) return DIV0;
  return Math.min(1, tails * tRight(Math.abs(t), df));
}

/**
 * Pearson's chi-squared test of observed against expected counts, with
 * (rows - 1)(cols - 1) degrees of freedom, or count - 1 for one row or column.
 */
function chiTest(args: readonly Arg[], ctx: CallContext): number | CellError {
  const actual = matrixOf(args[0], ctx);
  if (isCellError(actual)) return actual;
  const expected = matrixOf(args[1], ctx);
  if (isCellError(expected)) return expected;
  const { rows, cols } = actual;
  if (rows !== expected.rows || cols !== expected.cols || rows * cols === 1) return NA;
  let chi = 0;
  let error: CellError | undefined;
  forEachCell(actual, (a, i) => {
    const e = expected.get(Math.floor(i / cols), i % cols);
    if (isCellError(a)) error = a;
    else if (isCellError(e)) error = e;
    else if (typeof a !== 'number' || typeof e !== 'number') return true;
    else if (e === 0) error = DIV0;
    else {
      chi += (a - e) ** 2 / e;
      return true;
    }
    return false;
  });
  if (error) return error;
  const df = rows > 1 && cols > 1 ? (rows - 1) * (cols - 1) : rows * cols - 1;
  return gammaQ(df / 2, chi / 2);
}

/** The two-tailed F-test that two samples' variances are the same. */
function fTest(args: readonly Arg[], ctx: CallContext): number | CellError {
  const xs = numbersOf(args[0], ctx);
  if (isCellError(xs)) return xs;
  const ys = numbersOf(args[1], ctx);
  if (isCellError(ys)) return ys;
  const v1 = variance(xs, true);
  const v2 = variance(ys, true);
  if (!(v1 > 0) || !(v2 > 0)) return DIV0;
  const f = v1 / v2;
  const d1 = xs.length - 1;
  const d2 = ys.length - 1;
  return Math.min(1, 2 * Math.min(fLeft(f, d1, d2), fRight(f, d1, d2)));
}

/** The one-tailed z-test of a sample's mean against x, with sigma or the sample's spread. */
function zTest(args: readonly Arg[], ctx: CallContext): number | CellError {
  const xs = numbersOf(args[0], ctx);
  if (isCellError(xs)) return xs;
  const x = numberArg(args[1]);
  if (isCellError(x)) return x;
  if (xs.length === 0) return NA;
  let sigma: number;
  if (args[2] === undefined || args[2] === null) sigma = Math.sqrt(variance(xs, true));
  else {
    const given = numberArg(args[2]);
    if (isCellError(given)) return given;
    sigma = given;
  }
  if (!(sigma > 0)) return sigma < 0 ? NUM : DIV0;
  return normalCdf(-(mean(xs) - x) / (sigma / Math.sqrt(xs.length)));
}

function test(
  name: string,
  minArgs: number,
  maxArgs: number,
  args: FunctionDef['args'],
  fn: (args: readonly Arg[], ctx: CallContext) => number | CellError,
): FunctionDef {
  return {
    name,
    minArgs,
    maxArgs,
    args,
    call: (values, ctx) => {
      const result = fn(values, ctx);
      return isCellError(result) ? result : checkNumber(result);
    },
  };
}

const T_ARGS: FunctionDef['args'] = ['any', 'any', 'value', 'value'];
const Z_ARGS: FunctionDef['args'] = ['any', 'value', 'value'];

registerFunctions([
  test('T.TEST', 4, 4, T_ARGS, tTest),
  test('TTEST', 4, 4, T_ARGS, tTest),
  test('CHISQ.TEST', 2, 2, ['any', 'any'], chiTest),
  test('CHITEST', 2, 2, ['any', 'any'], chiTest),
  test('F.TEST', 2, 2, ['any', 'any'], fTest),
  test('FTEST', 2, 2, ['any', 'any'], fTest),
  test('Z.TEST', 2, 3, Z_ARGS, zTest),
  test('ZTEST', 2, 3, Z_ARGS, zTest),
]);
