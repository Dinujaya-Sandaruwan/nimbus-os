/**
 * Special functions behind the Math & Trig and Statistical categories:
 * factorials, binomial coefficients, the gamma and beta functions and
 * their incomplete forms, the error function, and a root finder for
 * inverting distributions. Pure numerics, no worksheet types.
 */

import { erfc } from './engineering';

const FACTORIALS: number[] = [1];
for (let n = 1; n <= 170; n++) FACTORIALS.push((FACTORIALS[n - 1] ?? 1) * n);

/** n! for a whole n from 0; Infinity past 170!. */
export function factorial(n: number): number {
  return n > 170 ? Infinity : (FACTORIALS[n] ?? NaN);
}

/**
 * The binomial coefficient n choose k for whole 0 <= k <= n, exact while it
 * fits in a double's 53 bits: each step's product is divisible by i.
 */
export function combin(n: number, k: number): number {
  const j = Math.min(k, n - k);
  if (j < 0) return 0;
  // Past this many factors the result overflows whatever n is.
  if (j > 1100) return Infinity;
  let c = 1;
  for (let i = 1; i <= j; i++) c = (c * (n - j + i)) / i;
  return Math.round(c);
}

// ---- Gamma ----

const LANCZOS_G = 7;
const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
];

/** ln Γ(x) for x > 0, by Lanczos's approximation (about 15 digits). */
export function gammaLn(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - gammaLn(1 - x);
  const z = x - 1;
  let a = LANCZOS[0] ?? 1;
  const t = z + LANCZOS_G + 0.5;
  for (let i = 1; i < LANCZOS.length; i++) a += (LANCZOS[i] ?? 0) / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

/** Γ(x): exact factorials for whole x, Lanczos otherwise, reflected below 1/2; NaN at 0, -1, -2... */
export function gamma(x: number): number {
  if (Number.isInteger(x)) return x <= 0 ? NaN : factorial(x - 1);
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  if (x > 171.7) return Infinity;
  const z = x - 1;
  let a = LANCZOS[0] ?? 1;
  const t = z + LANCZOS_G + 0.5;
  for (let i = 1; i < LANCZOS.length; i++) a += (LANCZOS[i] ?? 0) / (z + i);
  return Math.sqrt(2 * Math.PI) * t ** ((z + 0.5) / 2) * (t ** ((z + 0.5) / 2) * Math.exp(-t)) * a;
}

const EPS = 1e-16;
const TINY = 1e-300;

/**
 * The regularized incomplete gamma functions P(a, x) and Q(a, x) = 1 - P,
 * by a series below a + 1 and a continued fraction above, so neither loses
 * precision in its tail.
 */
export function gammaP(a: number, x: number): number {
  if (x <= 0) return 0;
  return x < a + 1 ? gammaSeries(a, x) : 1 - gammaFraction(a, x);
}

export function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  return x < a + 1 ? 1 - gammaSeries(a, x) : gammaFraction(a, x);
}

function gammaSeries(a: number, x: number): number {
  let ap = a;
  let term = 1 / a;
  let sum = term;
  for (let n = 0; n < 100000; n++) {
    ap++;
    term *= x / ap;
    sum += term;
    if (Math.abs(term) < Math.abs(sum) * EPS) break;
  }
  return sum * Math.exp(-x + a * Math.log(x) - gammaLn(a));
}

function gammaFraction(a: number, x: number): number {
  let b = x + 1 - a;
  let c = 1 / TINY;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i < 100000; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < TINY) d = TINY;
    c = b + an / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPS) break;
  }
  return Math.exp(-x + a * Math.log(x) - gammaLn(a)) * h;
}

// ---- Beta ----

/** ln B(a, b). */
export function betaLn(a: number, b: number): number {
  return gammaLn(a) + gammaLn(b) - gammaLn(a + b);
}

/**
 * The regularized incomplete beta function I_x(a, b) by its continued
 * fraction (modified Lentz), on whichever side of the mean converges.
 * `y` is 1 - x, passed in when the caller knows it more exactly.
 */
export function betaI(x: number, a: number, b: number, y = 1 - x): number {
  if (x <= 0) return 0;
  if (y <= 0) return 1;
  const front = Math.exp(a * Math.log(x) + b * Math.log(y) - betaLn(a, b));
  if (x < (a + 1) / (a + b + 2)) return (front * betaFraction(x, a, b)) / a;
  return 1 - (front * betaFraction(y, b, a)) / b;
}

function betaFraction(x: number, a: number, b: number): number {
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m < 100000; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c;
    if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < EPS) break;
  }
  return h;
}

// ---- Normal ----

/** The standard normal density. */
export function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/** The standard normal distribution Φ(z). */
export function normalCdf(z: number): number {
  return 0.5 * erfc(-z / Math.SQRT2);
}

/**
 * Φ⁻¹(p) for 0 < p < 1: Acklam's rational approximation, then a Halley
 * step against normalCdf for full double precision.
 */
export function normalInv(p: number): number {
  const a = [
    -39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716,
    2.506628277459239,
  ];
  const b = [
    -54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
    -13.28068155288572,
  ];
  const c = [
    -0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734,
    4.374664141464968, 2.938163982698783,
  ];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const poly = (k: number[], x: number) => k.reduce((total, coef) => total * x + coef, 0);
  let z: number;
  if (p < 0.02425) {
    const q = Math.sqrt(-2 * Math.log(p));
    z = poly(c, q) / (poly(d, q) * q + 1);
  } else if (p > 1 - 0.02425) {
    const q = Math.sqrt(-2 * Math.log1p(-p));
    z = -poly(c, q) / (poly(d, q) * q + 1);
  } else {
    const q = p - 0.5;
    const r = q * q;
    z = (poly(a, r) * q) / (poly(b, r) * r + 1);
  }
  for (let i = 0; i < 2; i++) {
    const e = normalCdf(z) - p;
    const u = e * Math.sqrt(2 * Math.PI) * Math.exp((z * z) / 2);
    z -= u / (1 + (z * u) / 2);
  }
  return z;
}

// ---- Root finding ----

/**
 * The x in [lo, hi] where `f` crosses `target`, for an increasing `f` (a
 * distribution function), by Brent's method; the bracket widens upward
 * first if it doesn't hold the crossing. NaN when it can't be found.
 */
export function solveIncreasing(
  f: (x: number) => number,
  target: number,
  lo: number,
  hi: number,
): number {
  let a = lo;
  let b = hi;
  let fa = f(a) - target;
  let fb = f(b) - target;
  for (let i = 0; fa * fb > 0 && i < 1100; i++) {
    a = b;
    fa = fb;
    b = b * 2 + 1;
    fb = f(b) - target;
  }
  if (fa === 0) return a;
  if (fb === 0) return b;
  if (fa * fb > 0 || Number.isNaN(fa * fb)) return NaN;
  let c = a;
  let fc = fa;
  let d = b - a;
  let e = d;
  for (let i = 0; i < 300; i++) {
    if (fb * fc > 0) {
      c = a;
      fc = fa;
      d = b - a;
      e = d;
    }
    if (Math.abs(fc) < Math.abs(fb)) {
      a = b;
      b = c;
      c = a;
      fa = fb;
      fb = fc;
      fc = fa;
    }
    const tol = 2 * Number.EPSILON * Math.abs(b) + 1e-300;
    const m = (c - b) / 2;
    if (Math.abs(m) <= tol || fb === 0) return b;
    if (Math.abs(e) >= tol && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p: number;
      let q: number;
      if (a === c) {
        p = 2 * m * s;
        q = 1 - s;
      } else {
        const qa = fa / fc;
        const r = fb / fc;
        p = s * (2 * m * qa * (qa - r) - (b - a) * (r - 1));
        q = (qa - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) q = -q;
      else p = -p;
      if (2 * p < Math.min(3 * m * q - Math.abs(tol * q), Math.abs(e * q))) {
        e = d;
        d = p / q;
      } else {
        d = m;
        e = d;
      }
    } else {
      d = m;
      e = d;
    }
    a = b;
    fa = fb;
    b += Math.abs(d) > tol ? d : m > 0 ? tol : -tol;
    fb = f(b) - target;
  }
  return b;
}

/** `e * ln`, but 0 when `e` is 0, so 0^0 terms in a density come out as 1. */
function times(e: number, ln: number): number {
  return e === 0 ? 0 : e * ln;
}

/** The gamma distribution's density at x >= 0 for shape a and scale s. */
export function gammaPdf(x: number, a: number, s: number): number {
  const z = x / s;
  return Math.exp(times(a - 1, Math.log(z)) - z - gammaLn(a)) / s;
}

/** The beta distribution's density at 0 <= x <= 1. */
export function betaPdf(x: number, a: number, b: number): number {
  return Math.exp(times(a - 1, Math.log(x)) + times(b - 1, Math.log1p(-x)) - betaLn(a, b));
}
