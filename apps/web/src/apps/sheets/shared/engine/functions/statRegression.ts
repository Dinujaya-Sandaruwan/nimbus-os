import { cellError, isCellError, type CellError } from '../../model/values';
import { ArrayValue, type Scalar } from '../calcValues';
import { checkNumber, toBool } from '../coerce';

import { numberArg, scalarArg } from './args';
import { DIV0, NA, NUM, VALUE, numberFunction } from './numberFunctions';
import { registerFunctions, type Arg, type CallContext, type FunctionDef } from './registry';
import { matrixOf, mean, pairedNumbers, sumProducts, sumSquares } from './statCore';

/**
 * Statistical: correlation, covariance and least-squares fits, from the
 * one-variable SLOPE and FORECAST to LINEST, LOGEST, TREND and GROWTH
 * with several variables.
 */

const REF = cellError('#REF!');

/** The sums a fit of y on x needs, from the pairs where both hold numbers. */
function pairSums(ys: Arg | undefined, xs: Arg | undefined, ctx: CallContext) {
  const pairs = pairedNumbers(xs, ys, ctx);
  if (isCellError(pairs)) return pairs;
  const { xs: x, ys: y } = pairs;
  return {
    n: x.length,
    mx: mean(x),
    my: mean(y),
    sxx: sumSquares(x),
    syy: sumSquares(y),
    sxy: sumProducts(x, y),
  };
}

type Sums = Exclude<ReturnType<typeof pairSums>, CellError>;

/** A function of the paired sums of two arrays; the first array is `ys`. */
function pairFunction(
  name: string,
  fn: (s: Sums) => number | CellError,
  order: 'yx' | 'xy' = 'yx',
): FunctionDef {
  return {
    name,
    minArgs: 2,
    maxArgs: 2,
    args: ['any', 'any'],
    call: ([a, b], ctx) => {
      const sums = order === 'yx' ? pairSums(a, b, ctx) : pairSums(b, a, ctx);
      if (isCellError(sums)) return sums;
      const result = fn(sums);
      return isCellError(result) ? result : checkNumber(result);
    },
  };
}

function correl({ n, sxx, syy, sxy }: Sums): number | CellError {
  if (n === 0 || sxx === 0 || syy === 0) return DIV0;
  return sxy / Math.sqrt(sxx * syy);
}

function slope({ n, sxx, sxy }: Sums): number | CellError {
  return n === 0 || sxx === 0 ? DIV0 : sxy / sxx;
}

function intercept(s: Sums): number | CellError {
  const m = slope(s);
  return isCellError(m) ? m : s.my - m * s.mx;
}

// ---------------------------------------------------------------------------
// Least squares with several variables (LINEST, LOGEST, TREND, GROWTH).

/** Rows of numbers from an argument: an error in it is the result, other non-numbers #VALUE!. */
function numberRows(arg: Arg | undefined, ctx: CallContext): number[][] | CellError {
  const matrix = matrixOf(arg, ctx);
  if (isCellError(matrix)) return matrix;
  const rows: number[][] = [];
  for (let r = 0; r < matrix.rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < matrix.cols; c++) {
      const value = matrix.get(r, c);
      if (isCellError(value)) return value;
      if (typeof value !== 'number') return VALUE;
      row.push(value);
    }
    rows.push(row);
  }
  return rows;
}

/**
 * How x values line up with y: 'same' (one variable, x the shape of y),
 * 'columns' (y a column, each column of x a variable) or 'rows' (y a row,
 * each row of x a variable).
 */
type Layout = 'same' | 'columns' | 'rows';

/** Known values as observations: `ys[i]` against the variables `xs[i]`. */
interface Observations {
  ys: number[];
  xs: number[][];
  layout: Layout;
  /** The number of variables. */
  k: number;
  /** y's shape, which new x values default to when x was left out. */
  rows: number;
  cols: number;
}

/** The variables of each observation in `x`, laid out as `layout` says. */
function observationsOf(x: number[][], layout: Layout): number[][] {
  if (layout === 'same') return x.flat().map((v) => [v]);
  if (layout === 'columns') return x.map((row) => [...row]);
  const cols = x[0]?.length ?? 0;
  return Array.from({ length: cols }, (_, c) => x.map((row) => row[c] ?? 0));
}

/** Reads known_y's and known_x's, or #REF! when their shapes don't fit together. */
function readKnown(
  yArg: Arg | undefined,
  xArg: Arg | undefined,
  ctx: CallContext,
): Observations | CellError {
  const y = numberRows(yArg, ctx);
  if (isCellError(y)) return y;
  const rows = y.length;
  const cols = y[0]?.length ?? 0;
  const ys = y.flat();
  if (xArg === undefined || xArg === null) {
    const xs = ys.map((_, i) => [i + 1]);
    return { ys, xs, layout: 'same', k: 1, rows, cols };
  }
  const x = numberRows(xArg, ctx);
  if (isCellError(x)) return x;
  const xRows = x.length;
  const xCols = x[0]?.length ?? 0;
  let layout: Layout;
  if (xRows === rows && xCols === cols) layout = 'same';
  else if (cols === 1 && xRows === rows) layout = 'columns';
  else if (rows === 1 && xCols === cols) layout = 'rows';
  else return REF;
  const k = layout === 'same' ? 1 : layout === 'columns' ? xCols : xRows;
  return { ys, xs: observationsOf(x, layout), layout, k, rows, cols };
}

/** A least-squares fit: coefficients by variable (0 for one dropped as collinear). */
interface Fit {
  b: number;
  m: number[];
  /** Standard errors of `m` and of `b` (NaN for b when forced to 0). */
  seM: number[];
  seB: number;
  r2: number;
  sey: number;
  f: number;
  df: number;
  ssreg: number;
  ssresid: number;
}

/**
 * Fits y = b + m1 x1 + ... + mk xk by least squares (b = 0 when not
 * `constant`), as LINEST does: a QR decomposition by modified Gram-Schmidt,
 * dropping a variable that is a combination of earlier ones (its
 * coefficient and standard error 0, as in Excel).
 */
function fit(ys: readonly number[], xs: readonly number[][], k: number, constant: boolean): Fit {
  const n = ys.length;
  const columns: number[][] = [];
  if (constant) columns.push(ys.map(() => 1));
  for (let j = 0; j < k; j++) columns.push(xs.map((row) => row[j] ?? 0));
  // Orthonormal columns q and the upper triangle r, over the kept columns.
  const q: number[][] = [];
  const r: number[][] = [];
  const kept: number[] = [];
  columns.forEach((column, j) => {
    const v = [...column];
    const norm0 = Math.hypot(...column);
    const coefficients = Array.from({ length: q.length }, () => 0);
    for (let pass = 0; pass < 2; pass++)
      q.forEach((qi, i) => {
        let dot = 0;
        for (let t = 0; t < n; t++) dot += (qi[t] ?? 0) * (v[t] ?? 0);
        coefficients[i] = (coefficients[i] ?? 0) + dot;
        for (let t = 0; t < n; t++) v[t] = (v[t] ?? 0) - dot * (qi[t] ?? 0);
      });
    const norm = Math.hypot(...v);
    if (norm0 === 0 || norm <= norm0 * 1e-13) return;
    q.push(v.map((x) => x / norm));
    for (let i = 0; i < r.length; i++) r[i]?.push(coefficients[i] ?? 0);
    r.push([...Array.from({ length: q.length - 1 }, () => 0), norm]);
    kept.push(j);
  });
  const p = q.length;
  // Coefficients: R beta = Q' y.
  const qty = q.map((qi) => qi.reduce((total, x, t) => total + x * (ys[t] ?? 0), 0));
  const beta = Array.from({ length: p }, () => 0);
  for (let i = p - 1; i >= 0; i--) {
    let total = qty[i] ?? 0;
    for (let j = i + 1; j < p; j++) total -= (r[i]?.[j] ?? 0) * (beta[j] ?? 0);
    beta[i] = total / (r[i]?.[i] ?? 1);
  }
  // R's inverse, for the coefficients' standard errors.
  const rInv = Array.from({ length: p }, () => Array.from({ length: p }, () => 0));
  for (let c = 0; c < p; c++)
    for (let i = c; i >= 0; i--) {
      let total = i === c ? 1 : 0;
      for (let j = i + 1; j <= c; j++) total -= (r[i]?.[j] ?? 0) * (rInv[j]?.[c] ?? 0);
      const row = rInv[i];
      if (row) row[c] = total / (r[i]?.[i] ?? 1);
    }
  const coefficient = Array.from({ length: columns.length }, () => 0);
  const se = Array.from({ length: columns.length }, () => 0);
  const predicted = ys.map(() => 0);
  kept.forEach((column, i) => {
    coefficient[column] = beta[i] ?? 0;
    for (let t = 0; t < n; t++)
      predicted[t] = (predicted[t] ?? 0) + (beta[i] ?? 0) * (columns[column]?.[t] ?? 0);
  });
  const my = constant ? mean(ys) : 0;
  let ssresid = 0;
  let ssreg = 0;
  for (let t = 0; t < n; t++) {
    ssresid += ((ys[t] ?? 0) - (predicted[t] ?? 0)) ** 2;
    ssreg += ((predicted[t] ?? 0) - my) ** 2;
  }
  const df = n - p;
  const sey = Math.sqrt(ssresid / df);
  kept.forEach((column, i) => {
    let total = 0;
    for (let j = 0; j < p; j++) total += (rInv[i]?.[j] ?? 0) ** 2;
    se[column] = sey * Math.sqrt(total);
  });
  const regressors = p - (constant ? 1 : 0);
  const offset = constant ? 1 : 0;
  return {
    b: constant ? (coefficient[0] ?? 0) : 0,
    m: coefficient.slice(offset),
    seM: se.slice(offset),
    seB: constant ? (se[0] ?? 0) : NaN,
    r2: ssreg / (ssreg + ssresid),
    sey,
    f: ssreg / regressors / (ssresid / df),
    df,
    ssreg,
    ssresid,
  };
}

/** An optional logical argument: TRUE when left out or empty. */
function flagArg(arg: Arg | undefined, fallback: boolean): boolean | CellError {
  if (arg === undefined || arg === null) return fallback;
  return toBool(scalarArg(arg));
}

/** A finite number for an output cell, or #NUM!. */
function cell(x: number): Scalar {
  return Number.isFinite(x) ? x : NUM;
}

/**
 * LINEST (or LOGEST when `exponential`, fitting ln y): the coefficients
 * last variable first then b, and with `stats` four more rows of standard
 * errors, r² and sey, F and df, and the sums of squares, padded with #N/A.
 */
function estimate(name: string, exponential: boolean): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 4,
    args: ['any', 'any', 'value', 'value'],
    call: ([yArg, xArg, constArg, statsArg], ctx) => {
      const known = readKnown(yArg, xArg, ctx);
      if (isCellError(known)) return known;
      const constant = flagArg(constArg, true);
      if (isCellError(constant)) return constant;
      const stats = flagArg(statsArg, false);
      if (isCellError(stats)) return stats;
      let { ys } = known;
      if (exponential) {
        if (ys.some((y) => y <= 0)) return NUM;
        ys = ys.map(Math.log);
      }
      const { k } = known;
      if (ys.length === 0) return VALUE;
      const result = fit(ys, known.xs, k, constant);
      const out = (x: number) => cell(exponential ? Math.exp(x) : x);
      const first: Scalar[] = [...result.m.map(out).reverse(), out(result.b)];
      if (!stats) return ArrayValue.fromRows([first]);
      const pad = (cells: Scalar[]) => [...cells, ...Array.from({ length: k - 1 }, () => NA)];
      return ArrayValue.fromRows([
        first,
        [...result.seM.map(cell).reverse(), constant ? cell(result.seB) : NA],
        pad([cell(result.r2), cell(result.sey)]),
        pad([cell(result.f), cell(result.df)]),
        pad([cell(result.ssreg), cell(result.ssresid)]),
      ]);
    },
  };
}

/** TREND (or GROWTH when `exponential`): the fitted values at new x values. */
function predict(name: string, exponential: boolean): FunctionDef {
  return {
    name,
    minArgs: 1,
    maxArgs: 4,
    args: ['any', 'any', 'any', 'value'],
    call: ([yArg, xArg, newArg, constArg], ctx) => {
      const known = readKnown(yArg, xArg, ctx);
      if (isCellError(known)) return known;
      const constant = flagArg(constArg, true);
      if (isCellError(constant)) return constant;
      let { ys } = known;
      if (exponential) {
        if (ys.some((y) => y <= 0)) return NUM;
        ys = ys.map(Math.log);
      }
      if (ys.length === 0) return VALUE;
      const { k, layout } = known;
      // New x values default to the known ones (1, 2, 3... in y's shape when those were left out).
      let fresh: number[][];
      if (newArg !== undefined && newArg !== null) {
        const read = numberRows(newArg, ctx);
        if (isCellError(read)) return read;
        fresh = read;
      } else if (xArg !== undefined && xArg !== null) {
        const read = numberRows(xArg, ctx);
        if (isCellError(read)) return read;
        fresh = read;
      } else {
        fresh = Array.from({ length: known.rows }, (_, r) =>
          Array.from({ length: known.cols }, (_, c) => r * known.cols + c + 1),
        );
      }
      const freshRows = fresh.length;
      const freshCols = fresh[0]?.length ?? 0;
      if (layout === 'columns' && freshCols !== k) return REF;
      if (layout === 'rows' && freshRows !== k) return REF;
      const result = fit(ys, known.xs, k, constant);
      const at = (vars: readonly number[]) => {
        let y = result.b;
        result.m.forEach((m, j) => (y += m * (vars[j] ?? 0)));
        return cell(exponential ? Math.exp(y) : y);
      };
      const points = observationsOf(fresh, layout);
      if (layout === 'same')
        return ArrayValue.build(freshRows, freshCols, (r, c) =>
          at(points[r * freshCols + c] ?? []),
        );
      if (layout === 'columns') return ArrayValue.build(freshRows, 1, (r) => at(points[r] ?? []));
      return ArrayValue.build(1, freshCols, (_r, c) => at(points[c] ?? []));
    },
  };
}

registerFunctions([
  pairFunction('CORREL', correl, 'xy'),
  pairFunction('PEARSON', correl, 'xy'),
  pairFunction('RSQ', (s) => {
    const r = correl(s);
    return isCellError(r) ? r : r * r;
  }),
  pairFunction('COVAR', ({ n, sxy }) => (n === 0 ? DIV0 : sxy / n), 'xy'),
  pairFunction('COVARIANCE.P', ({ n, sxy }) => (n === 0 ? DIV0 : sxy / n), 'xy'),
  pairFunction('COVARIANCE.S', ({ n, sxy }) => (n < 2 ? DIV0 : sxy / (n - 1)), 'xy'),
  pairFunction('SLOPE', slope),
  pairFunction('INTERCEPT', intercept),
  pairFunction('STEYX', ({ n, sxx, syy, sxy }) =>
    n < 3 || sxx === 0 ? DIV0 : Math.sqrt(Math.max(0, syy - (sxy * sxy) / sxx) / (n - 2)),
  ),
  ...['FORECAST', 'FORECAST.LINEAR'].map((name): FunctionDef => ({
    name,
    minArgs: 3,
    maxArgs: 3,
    args: ['value', 'any', 'any'],
    call: ([xArg, ys, xs], ctx) => {
      const x = numberArg(xArg);
      if (isCellError(x)) return x;
      const sums = pairSums(ys, xs, ctx);
      if (isCellError(sums)) return sums;
      const b = intercept(sums);
      const m = slope(sums);
      if (isCellError(m)) return m;
      return isCellError(b) ? b : checkNumber(b + m * x);
    },
  })),
  numberFunction('FISHER', 1, 1, ([x = 0]) => (Math.abs(x) >= 1 ? NUM : Math.atanh(x))),
  numberFunction('FISHERINV', 1, 1, ([y = 0]) => Math.tanh(y)),
  estimate('LINEST', false),
  estimate('LOGEST', true),
  predict('TREND', false),
  predict('GROWTH', true),
]);
