import { NUM, numberFunction as fn } from './numberFunctions';
import { registerFunctions } from './registry';
import {
  betaI,
  betaPdf,
  combin,
  factorial,
  gamma,
  gammaLn,
  gammaP,
  gammaPdf,
  gammaQ,
  solveIncreasing,
} from './special';

/**
 * Statistical: the binomial, negative binomial, hypergeometric and Poisson
 * counts, the exponential, gamma, beta and Weibull distributions, and the
 * gamma function itself, under current and legacy names.
 */

// ---- Counting distributions ----

/** ln(n choose k). */
function lnCombin(n: number, k: number): number {
  return gammaLn(n + 1) - gammaLn(k + 1) - gammaLn(n - k + 1);
}

/** n choose k times a^i times b^j, exactly while that fits and through logarithms past it. */
function chooseTimes(n: number, k: number, a: number, i: number, b: number, j: number): number {
  const c = combin(n, k);
  const direct = c * a ** i * b ** j;
  if (Number.isFinite(c) && direct > 1e-280) return direct;
  if ((a === 0 && i > 0) || (b === 0 && j > 0)) return 0;
  const ln = (base: number, e: number) => (e === 0 ? 0 : e * Math.log(base));
  return Math.exp(lnCombin(n, k) + ln(a, i) + ln(b, j));
}

function binomPmf(k: number, n: number, p: number): number {
  return chooseTimes(n, k, p, k, 1 - p, n - k);
}

/** P(X <= k): summed term by term for up to a thousand trials, else the incomplete beta. */
function binomCdf(k: number, n: number, p: number): number {
  if (k >= n) return 1;
  if (n > 1000) return betaI(1 - p, n - k, k + 1, p);
  let total = 0;
  for (let i = 0; i <= k; i++) total += binomPmf(i, n, p);
  return Math.min(1, total);
}

const isProbability = (p: number | undefined): p is number => p !== undefined && p >= 0 && p <= 1;

function binomDist([ks = 0, ns = 0, p, cumulative = 0]: number[]) {
  const k = Math.trunc(ks);
  const n = Math.trunc(ns);
  if (k < 0 || k > n || !isProbability(p)) return NUM;
  return cumulative ? binomCdf(k, n, p) : binomPmf(k, n, p);
}

/** P(s1 <= X <= s2); s2 left out (NaN) is s1. */
function binomRange([ns = 0, p, s1 = 0, s2 = NaN]: number[]) {
  const n = Math.trunc(ns);
  const from = Math.trunc(s1);
  const to = Math.trunc(Number.isNaN(s2) ? s1 : s2);
  if (!isProbability(p) || from < 0 || from > n || to < from || to > n) return NUM;
  if (n > 1000) return binomCdf(to, n, p) - (from > 0 ? binomCdf(from - 1, n, p) : 0);
  let total = 0;
  for (let i = from; i <= to; i++) total += binomPmf(i, n, p);
  return Math.min(1, total);
}

/** The smallest k whose cumulative binomial probability reaches alpha. */
function binomInv([ns = 0, p, alpha]: number[]) {
  const n = Math.trunc(ns);
  if (n < 0 || !isProbability(p) || !isProbability(alpha)) return NUM;
  let total = 0;
  for (let k = 0; k < n; k++) {
    total += binomPmf(k, n, p);
    if (total >= alpha) return k;
  }
  return n;
}

function negbinomDist([fs = 0, ss = 0, p, cumulative = 0]: number[]) {
  const f = Math.trunc(fs);
  const s = Math.trunc(ss);
  if (f < 0 || s < 1 || !isProbability(p)) return NUM;
  if (cumulative) return betaI(p, s, f + 1, 1 - p);
  return chooseTimes(f + s - 1, f, p, s, 1 - p, f);
}

function hypgeomPmf(k: number, n: number, successes: number, size: number): number {
  const top = combin(successes, k) * combin(size - successes, n - k);
  const bottom = combin(size, n);
  if (Number.isFinite(top) && Number.isFinite(bottom)) return top / bottom;
  return Math.exp(lnCombin(successes, k) + lnCombin(size - successes, n - k) - lnCombin(size, n));
}

function hypgeomDist([ks = 0, ns = 0, ms = 0, sizes = 0, cumulative = 0]: number[]) {
  const k = Math.trunc(ks);
  const n = Math.trunc(ns);
  const m = Math.trunc(ms);
  const size = Math.trunc(sizes);
  if (n <= 0 || n > size || m <= 0 || m > size || size <= 0) return NUM;
  const low = Math.max(0, n - size + m);
  if (k < low || k > Math.min(n, m)) return NUM;
  if (!cumulative) return hypgeomPmf(k, n, m, size);
  let total = 0;
  for (let i = low; i <= k; i++) total += hypgeomPmf(i, n, m, size);
  return Math.min(1, total);
}

function poissonDist([xs = 0, mean = 0, cumulative = 0]: number[]) {
  const x = Math.trunc(xs);
  if (x < 0 || mean < 0) return NUM;
  if (cumulative) return mean === 0 ? 1 : gammaQ(x + 1, mean);
  if (mean === 0) return x === 0 ? 1 : 0;
  const direct = x <= 170 ? (Math.exp(-mean) * mean ** x) / factorial(x) : 0;
  return direct > 1e-280 && Number.isFinite(direct)
    ? direct
    : Math.exp(x * Math.log(mean) - mean - gammaLn(x + 1));
}

// ---- Continuous distributions ----

function exponDist([x = 0, rate = 0, cumulative = 0]: number[]) {
  if (x < 0 || rate <= 0) return NUM;
  return cumulative ? -Math.expm1(-rate * x) : rate * Math.exp(-rate * x);
}

function gammaFn([x = 0]: number[]) {
  return x <= 0 && Number.isInteger(x) ? NUM : gamma(x);
}

/** ln Γ(x), exactly the log of a factorial for whole x. */
function gammaLnFn([x = 0]: number[]) {
  if (x <= 0) return NUM;
  return Number.isInteger(x) && x <= 171 ? Math.log(factorial(x - 1)) : gammaLn(x);
}

function gammaDist([x = 0, shape = 0, scale = 0, cumulative = 0]: number[]) {
  if (x < 0 || shape <= 0 || scale <= 0) return NUM;
  return cumulative ? gammaP(shape, x / scale) : gammaPdf(x, shape, scale);
}

function gammaInv([p, shape = 0, scale = 0]: number[]) {
  if (!isProbability(p) || p === 1 || shape <= 0 || scale <= 0) return NUM;
  return scale * solveIncreasing((x) => gammaP(shape, x), p, 0, shape);
}

/** Where x falls in [lo, hi], scaled to [0, 1]; undefined outside. */
function unitScale(x: number, lo: number, hi: number): number | undefined {
  return lo < hi && x >= lo && x <= hi ? (x - lo) / (hi - lo) : undefined;
}

function betaDist([x = 0, a = 0, b = 0, cumulative = 0, lo = 0, hi = 1]: number[]) {
  const y = unitScale(x, lo, hi);
  if (y === undefined || a <= 0 || b <= 0) return NUM;
  return cumulative ? betaI(y, a, b) : betaPdf(y, a, b) / (hi - lo);
}

function betaInv([p = 0, a = 0, b = 0, lo = 0, hi = 1]: number[]) {
  if (p <= 0 || p > 1 || a <= 0 || b <= 0 || lo >= hi) return NUM;
  return lo + (hi - lo) * solveIncreasing((y) => betaI(y, a, b), p, 0, 1);
}

function weibullDist([x = 0, shape = 0, scale = 0, cumulative = 0]: number[]) {
  if (x < 0 || shape <= 0 || scale <= 0) return NUM;
  const z = (x / scale) ** shape;
  return cumulative ? -Math.expm1(-z) : (shape / scale) * (x / scale) ** (shape - 1) * Math.exp(-z);
}

registerFunctions([
  fn('BINOM.DIST', 4, 4, binomDist),
  fn('BINOMDIST', 4, 4, binomDist),
  fn('BINOM.DIST.RANGE', 3, 4, binomRange, [undefined, undefined, undefined, NaN]),
  fn('BINOM.INV', 3, 3, binomInv),
  fn('CRITBINOM', 3, 3, binomInv),
  fn('NEGBINOM.DIST', 4, 4, negbinomDist),
  fn('NEGBINOMDIST', 3, 3, negbinomDist),
  fn('HYPGEOM.DIST', 5, 5, hypgeomDist),
  fn('HYPGEOMDIST', 4, 4, hypgeomDist),
  fn('POISSON.DIST', 3, 3, poissonDist),
  fn('POISSON', 3, 3, poissonDist),
  fn('EXPON.DIST', 3, 3, exponDist),
  fn('EXPONDIST', 3, 3, exponDist),
  fn('GAMMA', 1, 1, gammaFn),
  fn('GAMMALN', 1, 1, gammaLnFn),
  fn('GAMMALN.PRECISE', 1, 1, gammaLnFn),
  fn('GAMMA.DIST', 4, 4, gammaDist),
  fn('GAMMADIST', 4, 4, gammaDist),
  fn('GAMMA.INV', 3, 3, gammaInv),
  fn('GAMMAINV', 3, 3, gammaInv),
  fn('BETA.DIST', 4, 6, betaDist, [undefined, undefined, undefined, undefined, 0, 1]),
  fn(
    'BETADIST',
    3,
    5,
    ([x, a, b, lo = 0, hi = 1]) => betaDist([x ?? 0, a ?? 0, b ?? 0, 1, lo, hi]),
    [undefined, undefined, undefined, 0, 1],
  ),
  fn('BETA.INV', 3, 5, betaInv, [undefined, undefined, undefined, 0, 1]),
  fn('BETAINV', 3, 5, betaInv, [undefined, undefined, undefined, 0, 1]),
  fn('WEIBULL.DIST', 4, 4, weibullDist),
  fn('WEIBULL', 4, 4, weibullDist),
]);
