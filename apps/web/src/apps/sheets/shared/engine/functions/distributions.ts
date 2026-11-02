import { DIV0, NUM, numberFunction as fn } from './numberFunctions';
import { registerFunctions } from './registry';
import {
  betaI,
  betaLn,
  gammaLn,
  gammaP,
  gammaPdf,
  gammaQ,
  normalCdf,
  normalInv,
  normalPdf,
  solveIncreasing,
} from './special';

/**
 * Statistical: the normal, lognormal, Student's t, chi-squared and F
 * distributions, their inverses and the confidence intervals built on
 * them, under both the current and the legacy (Excel 2007) names.
 */

// ---- Distribution math, for fractional degrees of freedom too ----

/** P(T > t) for Student's t with `v` degrees of freedom. */
export function tRight(t: number, v: number): number {
  const t2 = t * t;
  const tail = 0.5 * betaI(v / (v + t2), v / 2, 0.5, t2 / (v + t2));
  return t > 0 ? tail : 1 - tail;
}

function tPdf(t: number, v: number): number {
  const ln = gammaLn((v + 1) / 2) - gammaLn(v / 2) - ((v + 1) / 2) * Math.log1p((t * t) / v);
  return Math.exp(ln) / Math.sqrt(v * Math.PI);
}

/** The t with P(T > t) = q. */
export function tInvRight(q: number, v: number): number {
  if (q === 0.5) return 0;
  if (q > 0.5) return -tInvRight(1 - q, v);
  return solveIncreasing((t) => -tRight(t, v), -q, 0, 1);
}

/** P(F <= x) for the F distribution with `d1` and `d2` degrees of freedom. */
export function fLeft(x: number, d1: number, d2: number): number {
  return betaI((d1 * x) / (d1 * x + d2), d1 / 2, d2 / 2, d2 / (d1 * x + d2));
}

/** P(F > x). */
export function fRight(x: number, d1: number, d2: number): number {
  return betaI(d2 / (d2 + d1 * x), d2 / 2, d1 / 2, (d1 * x) / (d2 + d1 * x));
}

function fPdf(x: number, d1: number, d2: number): number {
  if (x === 0) return d1 < 2 ? Infinity : d1 === 2 ? 1 : 0;
  const ln =
    (d1 / 2) * Math.log(d1) +
    (d2 / 2) * Math.log(d2) +
    (d1 / 2 - 1) * Math.log(x) -
    ((d1 + d2) / 2) * Math.log(d2 + d1 * x) -
    betaLn(d1 / 2, d2 / 2);
  return Math.exp(ln);
}

// ---- Worksheet functions ----

/** Degrees of freedom as Excel takes them: truncated, from 1 up to 10^10. */
function degrees(n: number | undefined): number | undefined {
  const v = Math.trunc(n ?? 0);
  return v >= 1 && v < 1e10 ? v : undefined;
}

const isProbability = (p: number | undefined): p is number => p !== undefined && p > 0 && p < 1;

function normDist([x = 0, m = 0, s = 0, cumulative = 0]: number[]) {
  if (s <= 0) return NUM;
  const z = (x - m) / s;
  return cumulative ? normalCdf(z) : normalPdf(z) / s;
}

function normInv([p, m = 0, s = 0]: number[]) {
  if (!isProbability(p) || s <= 0) return NUM;
  return m + s * normalInv(p);
}

function lognormDist([x = 0, m = 0, s = 0, cumulative = 1]: number[]) {
  if (x <= 0 || s <= 0) return NUM;
  const z = (Math.log(x) - m) / s;
  return cumulative ? normalCdf(z) : normalPdf(z) / (s * x);
}

function lognormInv([p, m = 0, s = 0]: number[]) {
  if (!isProbability(p) || s <= 0) return NUM;
  return Math.exp(m + s * normalInv(p));
}

function sNormInv([p]: number[]) {
  return isProbability(p) ? normalInv(p) : NUM;
}

function tDist([t = 0, df, cumulative = 0]: number[]) {
  const v = degrees(df);
  if (v === undefined) return NUM;
  return cumulative ? 1 - tRight(t, v) : tPdf(t, v);
}

function tDist2T([t = 0, df]: number[]) {
  const v = degrees(df);
  return v === undefined || t < 0 ? NUM : Math.min(1, 2 * tRight(t, v));
}

function tDistRT([t = 0, df]: number[]) {
  const v = degrees(df);
  return v === undefined ? NUM : tRight(t, v);
}

function tDistLegacy([t = 0, df, tails]: number[]) {
  const v = degrees(df);
  const k = Math.trunc(tails ?? 0);
  if (v === undefined || t < 0 || (k !== 1 && k !== 2)) return NUM;
  return Math.min(1, k * tRight(t, v));
}

function tInv([p, df]: number[]) {
  const v = degrees(df);
  if (v === undefined || !isProbability(p)) return NUM;
  return p < 0.5 ? -tInvRight(p, v) : tInvRight(1 - p, v);
}

function tInv2T([p = 0, df]: number[]) {
  const v = degrees(df);
  if (v === undefined || p <= 0 || p > 1) return NUM;
  return tInvRight(p / 2, v);
}

function chiDist([x = 0, df, cumulative = 0]: number[]) {
  const v = degrees(df);
  if (v === undefined || x < 0) return NUM;
  return cumulative ? gammaP(v / 2, x / 2) : gammaPdf(x, v / 2, 2);
}

function chiDistRT([x = 0, df]: number[]) {
  const v = degrees(df);
  return v === undefined || x < 0 ? NUM : gammaQ(v / 2, x / 2);
}

function chiInv([p = 0, df]: number[]) {
  const v = degrees(df);
  if (v === undefined || p < 0 || p >= 1) return NUM;
  return solveIncreasing((x) => gammaP(v / 2, x / 2), p, 0, v);
}

function chiInvRT([q = 0, df]: number[]) {
  const v = degrees(df);
  if (v === undefined || q <= 0 || q > 1) return NUM;
  return solveIncreasing((x) => -gammaQ(v / 2, x / 2), -q, 0, v);
}

function fDist([x = 0, df1, df2, cumulative = 0]: number[]) {
  const d1 = degrees(df1);
  const d2 = degrees(df2);
  if (d1 === undefined || d2 === undefined || x < 0) return NUM;
  return cumulative ? fLeft(x, d1, d2) : fPdf(x, d1, d2);
}

function fDistRT([x = 0, df1, df2]: number[]) {
  const d1 = degrees(df1);
  const d2 = degrees(df2);
  return d1 === undefined || d2 === undefined || x < 0 ? NUM : fRight(x, d1, d2);
}

function fInv([p = 0, df1, df2]: number[]) {
  const d1 = degrees(df1);
  const d2 = degrees(df2);
  if (d1 === undefined || d2 === undefined || p < 0 || p >= 1) return NUM;
  return solveIncreasing((x) => fLeft(x, d1, d2), p, 0, 1);
}

function fInvRT([q = 0, df1, df2]: number[]) {
  const d1 = degrees(df1);
  const d2 = degrees(df2);
  if (d1 === undefined || d2 === undefined || q <= 0 || q > 1) return NUM;
  return solveIncreasing((x) => -fRight(x, d1, d2), -q, 0, 1);
}

function confidenceNorm([alpha, s = 0, size = 0]: number[]) {
  const n = Math.trunc(size);
  if (!isProbability(alpha) || s <= 0 || n < 1) return NUM;
  return (-normalInv(alpha / 2) * s) / Math.sqrt(n);
}

function confidenceT([alpha, s = 0, size = 0]: number[]) {
  const n = Math.trunc(size);
  if (!isProbability(alpha) || s <= 0 || n < 1) return NUM;
  if (n === 1) return DIV0;
  return (tInvRight(alpha / 2, n - 1) * s) / Math.sqrt(n);
}

registerFunctions([
  fn('NORM.DIST', 4, 4, normDist),
  fn('NORMDIST', 4, 4, normDist),
  fn('NORM.INV', 3, 3, normInv),
  fn('NORMINV', 3, 3, normInv),
  fn('NORM.S.DIST', 2, 2, ([z = 0, c = 0]) => (c ? normalCdf(z) : normalPdf(z))),
  fn('NORMSDIST', 1, 1, ([z = 0]) => normalCdf(z)),
  fn('NORM.S.INV', 1, 1, sNormInv),
  fn('NORMSINV', 1, 1, sNormInv),
  fn('LOGNORM.DIST', 4, 4, lognormDist),
  fn('LOGNORMDIST', 3, 3, lognormDist),
  fn('LOGNORM.INV', 3, 3, lognormInv),
  fn('LOGINV', 3, 3, lognormInv),
  fn('PHI', 1, 1, ([z = 0]) => normalPdf(z)),
  fn('GAUSS', 1, 1, ([z = 0]) => normalCdf(z) - 0.5),
  fn('T.DIST', 3, 3, tDist),
  fn('T.DIST.2T', 2, 2, tDist2T),
  fn('T.DIST.RT', 2, 2, tDistRT),
  fn('TDIST', 3, 3, tDistLegacy),
  fn('T.INV', 2, 2, tInv),
  fn('T.INV.2T', 2, 2, tInv2T),
  fn('TINV', 2, 2, tInv2T),
  fn('CHISQ.DIST', 3, 3, chiDist),
  fn('CHISQ.DIST.RT', 2, 2, chiDistRT),
  fn('CHIDIST', 2, 2, chiDistRT),
  fn('CHISQ.INV', 2, 2, chiInv),
  fn('CHISQ.INV.RT', 2, 2, chiInvRT),
  fn('CHIINV', 2, 2, chiInvRT),
  fn('F.DIST', 4, 4, fDist),
  fn('F.DIST.RT', 3, 3, fDistRT),
  fn('FDIST', 3, 3, fDistRT),
  fn('F.INV', 3, 3, fInv),
  fn('F.INV.RT', 3, 3, fInvRT),
  fn('FINV', 3, 3, fInvRT),
  fn('CONFIDENCE.NORM', 3, 3, confidenceNorm),
  fn('CONFIDENCE', 3, 3, confidenceNorm),
  fn('CONFIDENCE.T', 3, 3, confidenceT),
]);
