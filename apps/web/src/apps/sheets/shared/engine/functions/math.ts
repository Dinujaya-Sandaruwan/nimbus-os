import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, MAX_ARRAY_CELLS, type Matrix, type RefValue } from '../calcValues';
import { checkNumber } from '../coerce';

import {
  collectNumbers,
  forEachNumber,
  integerArg,
  numberArg,
  optionalIntegerArg,
  optionalNumberArg,
  scalarArg,
} from './args';
import { parseCriteria, sizedLike } from './criteria';
import { DIV0, NUM, numberFunction } from './numberFunctions';
import { registerFunctions, type Arg, type CallContext, type FunctionDef } from './registry';
import { combin, factorial } from './special';
import {
  forEachCell,
  forEachMatchingNumber,
  ifsConditions,
  matrixOf,
  pairedNumbers,
} from './statCore';

/** Math & Trig functions. */

const VALUE = cellError('#VALUE!');
const CALC = cellError('#CALC!');

/** `n` times ten to the `k`, exactly as decimal text would give it. */
export function shiftDecimal(n: number, k: number): number {
  const [mantissa = '0', exponent = '0'] = String(n).split('e');
  return Number(`${mantissa}e${Number(exponent) + k}`);
}

/**
 * Rounds half away from zero at `digits` decimal places (negative digits
 * round to tens, hundreds...), on the number as Excel shows it to 15
 * significant digits, so ROUND(2.675, 2) is 2.68 as in Excel.
 */
export function roundHalfAway(x: number, digits: number): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  if (digits > 308) return x;
  if (digits < -308) return 0;
  const shown = Math.abs(Number(x.toPrecision(15)));
  const rounded = shiftDecimal(Math.round(shiftDecimal(shown, digits)), -digits);
  return x < 0 ? -rounded : rounded;
}

registerFunctions([
  {
    name: 'SUM',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let total = 0;
      const error = forEachNumber(args, ctx, (n) => (total += n));
      return error ?? checkNumber(total);
    },
  },
  {
    name: 'ABS',
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([number]) => {
      const n = numberArg(number);
      return isCellError(n) ? n : Math.abs(n);
    },
  },
  {
    name: 'ROUND',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([number, digits]) => {
      const n = numberArg(number);
      if (isCellError(n)) return n;
      const d = integerArg(digits);
      return isCellError(d) ? d : checkNumber(roundHalfAway(n, d));
    },
  },
  {
    name: 'SUMIF',
    minArgs: 2,
    maxArgs: 3,
    args: ['ref', 'value', 'ref'],
    call: ([range, criteria, sumRange], ctx) => {
      const area = (range as RefValue).area;
      const sumArea = sumRange === undefined ? area : (sumRange as RefValue).area;
      if (!area || !sumArea) return VALUE;
      const target = sizedLike(sumArea, area);
      const conditions = [{ area, criteria: parseCriteria(scalarArg(criteria)) }];
      let total = 0;
      const error = forEachMatchingNumber(ctx, conditions, target, (n) => (total += n));
      return error ?? checkNumber(total);
    },
  },
  {
    name: 'SUMIFS',
    minArgs: 3,
    maxArgs: 255,
    args: ['ref', 'ref', 'value'],
    repeat: 2,
    call: (args, ctx) => {
      const target = (args[0] as RefValue).area;
      if (!target) return VALUE;
      const conditions = ifsConditions(args, 1, target);
      if (isCellError(conditions)) return conditions;
      let total = 0;
      const error = forEachMatchingNumber(ctx, conditions, target, (n) => (total += n));
      return error ?? checkNumber(total);
    },
  },
  {
    name: 'RAND',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    volatile: true,
    call: (_args, ctx) => ctx.random(),
  },
  {
    name: 'SEQUENCE',
    minArgs: 1,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'value'],
    call: ([rowsArg, colsArg, startArg, stepArg]) => {
      const rows = optionalIntegerArg(rowsArg, 1);
      if (isCellError(rows)) return rows;
      const cols = optionalIntegerArg(colsArg, 1);
      if (isCellError(cols)) return cols;
      const start = optionalNumberArg(startArg, 1);
      if (isCellError(start)) return start;
      const step = optionalNumberArg(stepArg, 1);
      if (isCellError(step)) return step;
      if (rows < 0 || cols < 0) return VALUE;
      if (rows === 0 || cols === 0) return CALC;
      if (rows * cols > MAX_ARRAY_CELLS) return cellError('#NUM!');
      return ArrayValue.build(rows, cols, (row, col) => start + (row * cols + col) * step);
    },
  },
]);

/** Excel's GCD and LCM take whole numbers below 2^53. */
const MAX_WHOLE = 2 ** 53;

function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** The whole numbers in GCD's or LCM's arguments: #NUM! for a negative or one too large. */
function wholeNumbers(args: readonly Arg[], ctx: CallContext): number[] | CellError {
  const numbers = collectNumbers(args, ctx);
  if (isCellError(numbers)) return numbers;
  const whole = numbers.map(Math.trunc);
  return whole.some((n) => n < 0 || n >= MAX_WHOLE) ? NUM : whole;
}

/** a ^ b as the `^` operator gives it. */
export function power(a: number, b: number): number | CellError {
  if (a === 0 && b === 0) return NUM;
  if (a === 0 && b < 0) return DIV0;
  return a ** b;
}

/** log of x to a base, exact for whole powers of the base (LOG(125,5) is 3). */
function logBase(x: number, base: number): number | CellError {
  if (x <= 0 || base <= 0) return NUM;
  if (base === 1) return DIV0;
  if (base === 10) return Math.log10(x);
  if (base === 2) return Math.log2(x);
  const result = Math.log(x) / Math.log(base);
  const whole = Math.round(result);
  return base ** whole === x ? whole : result;
}

/** A random whole number from ceiling(bottom) to floor(top), or #NUM! when there is none. */
function randomBetween(bottom: number, top: number, ctx: CallContext): number | CellError {
  const lo = Math.ceil(bottom);
  const hi = Math.floor(top);
  if (lo > hi) return NUM;
  return lo + Math.floor(ctx.random() * (hi - lo + 1));
}

registerFunctions([
  {
    name: 'PRODUCT',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let product = 1;
      let count = 0;
      const error = forEachNumber(args, ctx, (n) => {
        product *= n;
        count++;
      });
      return error ?? (count ? checkNumber(product) : 0);
    },
  },
  {
    name: 'SUMSQ',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let total = 0;
      const error = forEachNumber(args, ctx, (n) => (total += n * n));
      return error ?? checkNumber(total);
    },
  },
  {
    name: 'SUMPRODUCT',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const matrices: Matrix[] = [];
      for (const arg of args) {
        const matrix = matrixOf(arg, ctx);
        if (isCellError(matrix)) return matrix;
        const first = matrices[0];
        if (first && (first.rows !== matrix.rows || first.cols !== matrix.cols)) return VALUE;
        matrices.push(matrix);
      }
      const { rows = 0, cols = 0 } = matrices[0] ?? {};
      let total = 0;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          let product = 1;
          for (const matrix of matrices) {
            const value = matrix.get(r, c);
            if (isCellError(value)) return value;
            // Text, logicals and blanks count as zero.
            product *= typeof value === 'number' ? value : 0;
          }
          total += product;
        }
      return checkNumber(total);
    },
  },
  ...(
    [
      ['SUMX2MY2', (x: number, y: number) => x * x - y * y],
      ['SUMX2PY2', (x: number, y: number) => x * x + y * y],
      ['SUMXMY2', (x: number, y: number) => (x - y) ** 2],
    ] as const
  ).map(([name, term]): FunctionDef => ({
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['any', 'any'],
    call: ([a, b], ctx) => {
      const pairs = pairedNumbers(a, b, ctx);
      if (isCellError(pairs)) return pairs;
      let total = 0;
      pairs.xs.forEach((x, i) => (total += term(x, pairs.ys[i] ?? 0)));
      return checkNumber(total);
    },
  })),
  numberFunction('MOD', 2, 2, ([n = 0, d = 0]) => {
    if (d === 0) return DIV0;
    const r = n % d;
    return r !== 0 && r < 0 !== d < 0 ? r + d : r;
  }),
  numberFunction('QUOTIENT', 2, 2, ([n = 0, d = 0]) => (d === 0 ? DIV0 : Math.trunc(n / d))),
  numberFunction('SIGN', 1, 1, ([n = 0]) => Math.sign(n)),
  numberFunction('POWER', 2, 2, ([a = 0, b = 0]) => power(a, b)),
  numberFunction('SQRT', 1, 1, ([n = 0]) => (n < 0 ? NUM : Math.sqrt(n))),
  numberFunction('SQRTPI', 1, 1, ([n = 0]) => (n < 0 ? NUM : Math.sqrt(n * Math.PI))),
  numberFunction('EXP', 1, 1, ([n = 0]) => Math.exp(n)),
  numberFunction('LN', 1, 1, ([n = 0]) => (n <= 0 ? NUM : Math.log(n))),
  numberFunction('LOG10', 1, 1, ([n = 0]) => (n <= 0 ? NUM : Math.log10(n))),
  numberFunction('LOG', 1, 2, ([n = 0, base = 10]) => logBase(n, base), [undefined, 10]),
  numberFunction('FACT', 1, 1, ([n = 0]) => (n < 0 ? NUM : factorial(Math.trunc(n)))),
  numberFunction('FACTDOUBLE', 1, 1, ([n = 0]) => {
    if (n < 0) return NUM;
    let product = 1;
    for (let k = Math.trunc(n); k > 1 && Number.isFinite(product); k -= 2) product *= k;
    return product;
  }),
  numberFunction('COMBIN', 2, 2, ([n = 0, k = 0]) => {
    const [whole, chosen] = [Math.trunc(n), Math.trunc(k)];
    return whole < 0 || chosen < 0 || whole < chosen ? NUM : combin(whole, chosen);
  }),
  numberFunction('COMBINA', 2, 2, ([n = 0, k = 0]) => {
    const [whole, chosen] = [Math.trunc(n), Math.trunc(k)];
    if (whole < 0 || chosen < 0) return NUM;
    if (whole === 0) return chosen === 0 ? 1 : 0;
    return combin(whole + chosen - 1, chosen);
  }),
  numberFunction('PERMUT', 2, 2, ([n = 0, k = 0]) => {
    const [whole, chosen] = [Math.trunc(n), Math.trunc(k)];
    if (whole <= 0 || chosen < 0 || whole < chosen) return NUM;
    let product = 1;
    for (let i = 0; i < chosen && Number.isFinite(product); i++) product *= whole - i;
    return product;
  }),
  numberFunction('PERMUTATIONA', 2, 2, ([n = 0, k = 0]) => {
    const [whole, chosen] = [Math.trunc(n), Math.trunc(k)];
    return whole < 0 || chosen < 0 ? NUM : whole ** chosen;
  }),
  {
    name: 'MULTINOMIAL',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const numbers = collectNumbers(args, ctx);
      if (isCellError(numbers)) return numbers;
      let total = 0;
      let product = 1;
      for (const n of numbers) {
        const whole = Math.trunc(n);
        if (whole < 0) return NUM;
        total += whole;
        product *= combin(total, whole);
      }
      return checkNumber(product);
    },
  },
  {
    name: 'GCD',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const numbers = wholeNumbers(args, ctx);
      return isCellError(numbers) ? numbers : numbers.reduce(gcd, 0);
    },
  },
  {
    name: 'LCM',
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      const numbers = wholeNumbers(args, ctx);
      if (isCellError(numbers)) return numbers;
      let lcm = 1;
      for (const n of numbers) {
        if (n === 0) return 0;
        lcm = (lcm / gcd(lcm, n)) * n;
      }
      return checkNumber(lcm);
    },
  },
  {
    name: 'SERIESSUM',
    minArgs: 4,
    maxArgs: 4,
    args: ['value', 'value', 'value', 'any'],
    call: ([xArg, nArg, mArg, coefficients], ctx) => {
      const x = numberArg(xArg);
      if (isCellError(x)) return x;
      const n = numberArg(nArg);
      if (isCellError(n)) return n;
      const m = numberArg(mArg);
      if (isCellError(m)) return m;
      const matrix = matrixOf(coefficients, ctx);
      if (isCellError(matrix)) return matrix;
      let total = 0;
      let error: CellError | undefined;
      forEachCell(matrix, (a, i) => {
        if (typeof a !== 'number') {
          error = isCellError(a) ? a : VALUE;
          return false;
        }
        const term = power(x, n + i * m);
        if (isCellError(term)) {
          error = term;
          return false;
        }
        total += a * term;
        return true;
      });
      return error ?? checkNumber(total);
    },
  },
  {
    name: 'RANDBETWEEN',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    volatile: true,
    call: ([bottom, top], ctx) => {
      const lo = numberArg(bottom);
      if (isCellError(lo)) return lo;
      const hi = numberArg(top);
      return isCellError(hi) ? hi : randomBetween(lo, hi, ctx);
    },
  },
  {
    name: 'RANDARRAY',
    minArgs: 0,
    maxArgs: 5,
    args: ['value', 'value', 'value', 'value', 'value'],
    volatile: true,
    call: ([rowsArg, colsArg, minArg, maxArg, wholeArg], ctx) => {
      const rows = optionalIntegerArg(rowsArg, 1);
      if (isCellError(rows)) return rows;
      const cols = optionalIntegerArg(colsArg, 1);
      if (isCellError(cols)) return cols;
      const min = optionalNumberArg(minArg, 0);
      if (isCellError(min)) return min;
      const max = optionalNumberArg(maxArg, 1);
      if (isCellError(max)) return max;
      const whole = optionalNumberArg(wholeArg, 0);
      if (isCellError(whole)) return whole;
      if (rows < 0 || cols < 0 || min > max) return VALUE;
      if (rows === 0 || cols === 0) return CALC;
      if (rows * cols > MAX_ARRAY_CELLS) return NUM;
      if (whole && Math.ceil(min) > Math.floor(max)) return VALUE;
      return ArrayValue.build(rows, cols, () =>
        whole ? randomBetween(min, max, ctx) : min + ctx.random() * (max - min),
      );
    },
  },
]);
