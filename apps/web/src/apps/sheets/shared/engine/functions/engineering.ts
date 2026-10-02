import { cellError, isCellError, type CellError } from '../../model/values';
import { checkNumber } from '../coerce';

import { numberArg, scalarArg } from './args';
import { registerFunctions, type Arg, type FunctionDef } from './registry';

/**
 * Engineering functions over real numbers: the error function (ERF, ERFC)
 * and the Bessel functions (BESSELI, BESSELJ, BESSELK, BESSELY).
 */

const VALUE = cellError('#VALUE!');
const NUM = cellError('#NUM!');

/** A number argument as the engineering functions take it: logicals are #VALUE!. */
function engineeringNumber(arg: Arg | undefined): number | CellError {
  const value = scalarArg(arg);
  if (typeof value === 'boolean') return VALUE;
  return numberArg(value);
}

const TWO_OVER_ROOT_PI = 2 / Math.sqrt(Math.PI);

/** erf for |x| below about 2.5, by a series of positive terms, so nothing cancels. */
function erfSeries(x: number): number {
  const x2 = x * x;
  let term = x;
  let sum = x;
  for (let n = 1; n < 500; n++) {
    term *= (2 * x2) / (2 * n + 1);
    sum += term;
    if (Math.abs(term) <= Math.abs(sum) * 1e-17) break;
  }
  return TWO_OVER_ROOT_PI * Math.exp(-x2) * sum;
}

/** erfc for x of 2 and up, by its continued fraction (modified Lentz). */
function erfcFraction(x: number): number {
  const tiny = 1e-300;
  let f = x;
  let c = x;
  let d = 0;
  for (let n = 1; n < 5000; n++) {
    const a = n / 2;
    d = x + a * d;
    d = d === 0 ? 1 / tiny : 1 / d;
    c = x + a / c;
    if (c === 0) c = tiny;
    const delta = c * d;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / Math.sqrt(Math.PI) / f;
}

/** The error function, to about 15 digits. */
export function erf(x: number): number {
  if (x < 0) return -erf(-x);
  return x < 2 ? erfSeries(x) : 1 - erfcFraction(x);
}

/** The complementary error function 1 - erf(x), keeping its precision where it is tiny. */
export function erfc(x: number): number {
  if (x < 0) return 2 - erfc(-x);
  return x < 2 ? 1 - erfSeries(x) : erfcFraction(x);
}

// ---- Bessel functions ----

/** 16-point Gauss–Legendre nodes and weights on [-1, 1]. */
const GAUSS = ((n: number) => {
  const nodes: number[] = [];
  const weights: number[] = [];
  for (let i = 0; i < n; i++) {
    let z = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    let derivative = 1;
    for (let iteration = 0; iteration < 100; iteration++) {
      let p1 = 1;
      let p2 = 0;
      for (let j = 1; j <= n; j++) {
        const p3 = p2;
        p2 = p1;
        p1 = ((2 * j - 1) * z * p2 - (j - 1) * p3) / j;
      }
      derivative = (n * (z * p1 - p2)) / (z * z - 1);
      const next = z - p1 / derivative;
      const done = Math.abs(next - z) < 1e-16;
      z = next;
      if (done) break;
    }
    nodes.push(z);
    weights.push(2 / ((1 - z * z) * derivative * derivative));
  }
  return { nodes, weights };
})(16);

/** ∫ f over [a, b] by Gauss–Legendre on `panels` equal panels. */
function integrate(f: (t: number) => number, a: number, b: number, panels: number): number {
  const width = (b - a) / panels;
  let sum = 0;
  for (let p = 0; p < panels; p++) {
    const mid = a + (p + 0.5) * width;
    for (let i = 0; i < GAUSS.nodes.length; i++)
      sum += (GAUSS.weights[i] ?? 0) * f(mid + ((GAUSS.nodes[i] ?? 0) * width) / 2);
  }
  return (sum * width) / 2;
}

/** (x/2)^n / n!, the first term of the J and I series. */
function seriesStart(x: number, n: number): number {
  let term = 1;
  for (let i = 1; i <= n; i++) term *= x / 2 / i;
  return term;
}

/** J_n(x) or I_n(x) by their power series; `sign` -1 alternates the terms (J). */
function besselSeries(x: number, n: number, sign: 1 | -1): number {
  const q = (x * x) / 4;
  let term = seriesStart(x, n);
  let sum = term;
  for (let k = 1; k < 100_000; k++) {
    term *= (sign * q) / (k * (k + n));
    sum += term;
    if (Math.abs(term) <= Math.abs(sum) * 1e-17 || !Number.isFinite(sum)) break;
  }
  return sum;
}

/** J_n(x), the Bessel function of the first kind. */
export function besselJ(x: number, n: number): number {
  // While (x/2)^2 stays under n + 1 the series' terms only shrink, so it
  // is exact; past that they cancel, and the trapezoidal rule on
  // J_n(x) = 1/2π ∫ cos(nτ - x sin τ) dτ over a period converges to
  // machine precision instead.
  if ((x * x) / 4 <= n + 4) return besselSeries(x, n, -1);
  const points = n + Math.ceil(Math.abs(x)) + 64;
  let sum = 0;
  for (let k = 0; k < points; k++) {
    const tau = (2 * Math.PI * k) / points;
    sum += Math.cos(n * tau - x * Math.sin(tau));
  }
  return sum / points;
}

/** I_n(x), the modified Bessel function of the first kind. */
export function besselI(x: number, n: number): number {
  return besselSeries(x, n, 1);
}

/**
 * K_n(x) for x > 0, the modified Bessel function of the second kind, from
 * K_n(x) = ∫₀^∞ e^(-x cosh t) cosh(nt) dt. The integrand is smooth and
 * dies off doubly exponentially, where the trapezoidal rule is exact to
 * rounding.
 */
export function besselK(x: number, n: number): number {
  const h = 0.05;
  const at = (t: number) => {
    const both = n === 0 ? 1 : (1 + Math.exp(-2 * n * t)) / 2;
    return Math.exp(n * t - x * Math.cosh(t)) * both;
  };
  let sum = at(0) / 2;
  for (let k = 1; k < 1_000_000; k++) {
    const t = k * h;
    const f = at(t);
    sum += f;
    if (n < x * Math.sinh(t) && f <= sum * 1e-18) break;
  }
  return sum * h;
}

/** Y_0(x) or Y_1(x) for x > 0, from their integral representation. */
function besselYIntegral(x: number, n: 0 | 1): number {
  const oscillating = integrate(
    (theta) => Math.sin(x * Math.sin(theta) - n * theta),
    0,
    Math.PI,
    Math.min(Math.ceil(x / 2) + 8, 200_000),
  );
  // Integrate the decaying part until the integrand is negligible.
  let end = 1;
  while (n * end - x * Math.sinh(end) > -45) end += 1;
  const decaying = integrate(
    (t) =>
      n === 0 ? 2 * Math.exp(-x * Math.sinh(t)) : 2 * Math.sinh(t) * Math.exp(-x * Math.sinh(t)),
    0,
    end,
    Math.ceil(end * 2),
  );
  return (oscillating - decaying) / Math.PI;
}

/** Y_n(x) for x > 0, the Bessel function of the second kind: Y_0 and Y_1, then upward recurrence. */
export function besselY(x: number, n: number): number {
  const y0 = besselYIntegral(x, 0);
  if (n === 0) return y0;
  let previous = y0;
  let current = besselYIntegral(x, 1);
  for (let k = 1; k < n; k++) {
    const next = ((2 * k) / x) * current - previous;
    previous = current;
    current = next;
    if (!Number.isFinite(current)) break;
  }
  return current;
}

/** A BESSEL function: n is truncated and must not be negative. */
function bessel(
  name: string,
  fn: (x: number, n: number) => number,
  positiveOnly: boolean,
): FunctionDef {
  return {
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([xArg, nArg]) => {
      const x = engineeringNumber(xArg);
      if (isCellError(x)) return x;
      const order = engineeringNumber(nArg);
      if (isCellError(order)) return order;
      const n = Math.trunc(order);
      if (n < 0 || (positiveOnly && x <= 0)) return NUM;
      return checkNumber(fn(x, n));
    },
  };
}

/** A one-argument error function. */
function errorFunction(name: string, fn: (x: number) => number): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 1,
    args: ['value'],
    call: ([xArg]) => {
      const x = engineeringNumber(xArg);
      return isCellError(x) ? x : fn(x);
    },
  };
}

registerFunctions([
  {
    name: 'ERF',
    minArgs: 1,
    maxArgs: 2,
    args: ['value', 'value'],
    call: ([lowerArg, upperArg]) => {
      const lower = engineeringNumber(lowerArg);
      if (isCellError(lower)) return lower;
      if (upperArg === undefined || upperArg === null) return erf(lower);
      const upper = engineeringNumber(upperArg);
      if (isCellError(upper)) return upper;
      // Far out on the same side, the difference of erfc keeps its digits.
      if (lower > 0.5 && upper > 0.5) return erfc(lower) - erfc(upper);
      return erf(upper) - erf(lower);
    },
  },
  errorFunction('ERF.PRECISE', erf),
  errorFunction('ERFC', erfc),
  errorFunction('ERFC.PRECISE', erfc),
  bessel('BESSELI', besselI, false),
  bessel('BESSELJ', besselJ, false),
  bessel('BESSELK', besselK, true),
  bessel('BESSELY', besselY, true),
]);
