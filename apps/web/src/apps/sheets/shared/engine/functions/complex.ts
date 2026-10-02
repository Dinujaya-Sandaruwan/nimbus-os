import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, RefValue, type Scalar } from '../calcValues';
import { numberToText } from '../numberText';

import { numberArg, scalarArg } from './args';
import { registerFunctions, type Arg, type CallContext, type FunctionDef } from './registry';

/**
 * The engineering functions on complex numbers, which Excel keeps as text
 * like "3+4i" or "-2.5j": COMPLEX, IMREAL, IMSUM, IMSQRT and the rest.
 */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');
const DIV0 = cellError('#DIV/0!');

type Suffix = 'i' | 'j';

/** A complex number; `suffix` is undefined when it was written as a plain real number. */
export interface Complex {
  re: number;
  im: number;
  suffix?: Suffix;
}

const UNSIGNED = String.raw`(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`;
const REAL_ONLY = new RegExp(`^[+-]?${UNSIGNED}$`);
const IMAGINARY_ONLY = new RegExp(`^([+-]?)(${UNSIGNED})?([ij])$`);
const BOTH = new RegExp(`^([+-]?${UNSIGNED})([+-])(${UNSIGNED})?([ij])$`);

/**
 * Reads a complex number as Excel's IM functions do: a number, or text in
 * the form `x`, `yi`, `x+yi` or `x-yj` (a lone `i` is 1). Blank is 0;
 * logicals are #VALUE! and other text #NUM!.
 */
export function parseComplex(value: Scalar): Complex | CellError {
  if (value === null) return { re: 0, im: 0 };
  if (isCellError(value)) return value;
  if (typeof value === 'boolean') return VALUE;
  if (typeof value === 'number') return { re: value, im: 0 };
  if (REAL_ONLY.test(value)) return { re: Number(value), im: 0 };
  const imaginary = IMAGINARY_ONLY.exec(value);
  if (imaginary) {
    const [, sign, digits, suffix] = imaginary;
    const size = digits === undefined ? 1 : Number(digits);
    return { re: 0, im: sign === '-' ? -size : size, suffix: suffix as Suffix };
  }
  const both = BOTH.exec(value);
  if (both) {
    const [, real = '0', sign, digits, suffix] = both;
    const size = digits === undefined ? 1 : Number(digits);
    return { re: Number(real), im: sign === '-' ? -size : size, suffix: suffix as Suffix };
  }
  return NUM;
}

/** The suffix two numbers share: #VALUE! when one says `i` and the other `j`. */
function joinSuffix(a: Suffix | undefined, b: Suffix | undefined): Suffix | undefined | CellError {
  if (a && b && a !== b) return VALUE;
  return a ?? b;
}

/** A complex number as Excel writes it: "3+4i", "-i", "2.5", "0". */
export function formatComplex(re: number, im: number, suffix: Suffix = 'i'): string | CellError {
  if (!Number.isFinite(re) || !Number.isFinite(im)) return NUM;
  const real = numberToText(re);
  const imaginary = numberToText(im);
  if (imaginary === '0') return real;
  const coefficient = imaginary === '1' ? '' : imaginary === '-1' ? '-' : imaginary;
  if (real === '0') return `${coefficient}${suffix}`;
  const sign = coefficient.startsWith('-') ? '' : '+';
  return `${real}${sign}${coefficient}${suffix}`;
}

/** A complex number argument. */
function complexArg(arg: Arg | undefined): Complex | CellError {
  return parseComplex(scalarArg(arg));
}

/** A real number argument that must not be a logical. */
function realArg(arg: Arg | undefined): number | CellError {
  const value = scalarArg(arg);
  if (typeof value === 'boolean') return VALUE;
  return numberArg(value);
}

type Pair = readonly [number, number];

const multiply = ([a, b]: Pair, [c, d]: Pair): Pair => [a * c - b * d, a * d + b * c];

function divide([a, b]: Pair, [c, d]: Pair): Pair | CellError {
  const denominator = c * c + d * d;
  if (denominator === 0) return NUM;
  return [(a * c + b * d) / denominator, (b * c - a * d) / denominator];
}

const sin = ([a, b]: Pair): Pair => [Math.sin(a) * Math.cosh(b), Math.cos(a) * Math.sinh(b)];
const cos = ([a, b]: Pair): Pair => [Math.cos(a) * Math.cosh(b), -Math.sin(a) * Math.sinh(b)];
const sinh = ([a, b]: Pair): Pair => [Math.sinh(a) * Math.cos(b), Math.cosh(a) * Math.sin(b)];
const cosh = ([a, b]: Pair): Pair => [Math.cosh(a) * Math.cos(b), Math.sinh(a) * Math.sin(b)];

function ln([a, b]: Pair): Pair | CellError {
  if (a === 0 && b === 0) return NUM;
  return [Math.log(Math.hypot(a, b)), Math.atan2(b, a)];
}

function logBase(z: Pair, base: number): Pair | CellError {
  const result = ln(z);
  if (isCellError(result)) return result;
  return [result[0] / Math.log(base), result[1] / Math.log(base)];
}

/** z to a real power, by De Moivre's formula as Excel computes it. */
function power([a, b]: Pair, n: number): Pair | CellError {
  if (a === 0 && b === 0) return n > 0 ? [0, 0] : NUM;
  const r = Math.hypot(a, b) ** n;
  const theta = Math.atan2(b, a) * n;
  return [r * Math.cos(theta), r * Math.sin(theta)];
}

/** A function of one complex number giving a complex number. */
function complexFunction(name: string, fn: (z: Pair) => Pair | CellError): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const z = complexArg(arg);
      if (isCellError(z)) return z;
      const result = fn([z.re, z.im]);
      return isCellError(result) ? result : formatComplex(result[0], result[1], z.suffix);
    },
  };
}

/** A function of one complex number giving a real number. */
function realFunction(name: string, fn: (z: Complex) => number | CellError): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([arg]) => {
      const z = complexArg(arg);
      return isCellError(z) ? z : fn(z);
    },
  };
}

/** A function of two complex numbers. */
function binaryFunction(name: string, fn: (a: Pair, b: Pair) => Pair | CellError): FunctionDef {
  return {
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([x, y]) => {
      const a = complexArg(x);
      if (isCellError(a)) return a;
      const b = complexArg(y);
      if (isCellError(b)) return b;
      const suffix = joinSuffix(a.suffix, b.suffix);
      if (isCellError(suffix)) return suffix;
      const result = fn([a.re, a.im], [b.re, b.im]);
      return isCellError(result) ? result : formatComplex(result[0], result[1], suffix);
    },
  };
}

/** Visits the complex numbers in IMSUM's and IMPRODUCT's arguments; blank cells are skipped. */
function forEachComplex(
  args: readonly Arg[],
  ctx: CallContext,
  visit: (z: Complex) => void,
): CellError | undefined {
  let error: CellError | undefined;
  const take = (value: Scalar): boolean => {
    const z = parseComplex(value);
    if (isCellError(z)) {
      error = z;
      return false;
    }
    visit(z);
    return true;
  };
  for (const arg of args) {
    if (arg instanceof RefValue) ctx.forEachValue(arg, take);
    else if (arg instanceof ArrayValue) {
      for (const value of arg.data) if (value !== null && !take(value)) break;
    } else take(scalarArg(arg));
    if (error) return error;
  }
  return undefined;
}

/** IMSUM or IMPRODUCT: folds every number in the arguments. */
function fold(name: string, start: Pair, step: (acc: Pair, z: Pair) => Pair): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 255,
    args: ['any'],
    call: (args, ctx) => {
      let acc = start;
      const state: { suffix?: Suffix; mixed: boolean } = { mixed: false };
      const error = forEachComplex(args, ctx, (z) => {
        const joined = joinSuffix(state.suffix, z.suffix);
        if (isCellError(joined)) state.mixed = true;
        else state.suffix = joined;
        acc = step(acc, [z.re, z.im]);
      });
      if (error) return error;
      if (state.mixed) return VALUE;
      return formatComplex(acc[0], acc[1], state.suffix);
    },
  };
}

const reciprocal = (fn: (z: Pair) => Pair) => (z: Pair) => divide([1, 0], fn(z));

registerFunctions([
  {
    name: 'COMPLEX',
    minArgs: 2,
    maxArgs: 3,
    args: ['value', 'value', 'value'],
    call: ([reArg, imArg, suffixArg]) => {
      const re = realArg(reArg);
      if (isCellError(re)) return re;
      const im = realArg(imArg);
      if (isCellError(im)) return im;
      const suffix = scalarArg(suffixArg);
      if (suffix !== null && suffix !== '' && suffix !== 'i' && suffix !== 'j') return VALUE;
      return formatComplex(re, im, suffix === 'j' ? 'j' : 'i');
    },
  },
  realFunction('IMREAL', (z) => z.re),
  realFunction('IMAGINARY', (z) => z.im),
  realFunction('IMABS', (z) => Math.hypot(z.re, z.im)),
  realFunction('IMARGUMENT', (z) => (z.re === 0 && z.im === 0 ? DIV0 : Math.atan2(z.im, z.re))),
  complexFunction('IMCONJUGATE', ([a, b]) => [a, b === 0 ? 0 : -b]),
  binaryFunction('IMSUB', ([a, b], [c, d]) => [a - c, b - d]),
  binaryFunction('IMDIV', divide),
  fold('IMSUM', [0, 0], ([a, b], [c, d]) => [a + c, b + d]),
  fold('IMPRODUCT', [1, 0], multiply),
  {
    name: 'IMPOWER',
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([zArg, nArg]) => {
      const z = complexArg(zArg);
      if (isCellError(z)) return z;
      const n = realArg(nArg);
      if (isCellError(n)) return n;
      const result = power([z.re, z.im], n);
      return isCellError(result) ? result : formatComplex(result[0], result[1], z.suffix);
    },
  },
  complexFunction('IMSQRT', (z) => power(z, 0.5)),
  complexFunction('IMEXP', ([a, b]) => [Math.exp(a) * Math.cos(b), Math.exp(a) * Math.sin(b)]),
  complexFunction('IMLN', ln),
  complexFunction('IMLOG10', (z) => logBase(z, 10)),
  complexFunction('IMLOG2', (z) => logBase(z, 2)),
  complexFunction('IMSIN', sin),
  complexFunction('IMCOS', cos),
  complexFunction('IMTAN', (z) => divide(sin(z), cos(z))),
  complexFunction('IMCOT', (z) => divide(cos(z), sin(z))),
  complexFunction('IMSEC', reciprocal(cos)),
  complexFunction('IMCSC', reciprocal(sin)),
  complexFunction('IMSINH', sinh),
  complexFunction('IMCOSH', cosh),
  complexFunction('IMSECH', reciprocal(cosh)),
  complexFunction('IMCSCH', reciprocal(sinh)),
]);
