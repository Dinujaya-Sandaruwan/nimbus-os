import type { Trendline } from '../../shared/model/charts';

/**
 * Trendlines as Excel fits them (Format Trendline): least squares on the
 * series' points, with the logarithmic, exponential and power fits made
 * linear by taking logs, and R² measured on that linear form, as Excel
 * (and LINEST) report it. Charts with categories fit against 1, 2, 3...
 */

/** A piece of a trendline's equation; exponents are superscript. */
export interface EquationPart {
  text: string;
  superscript?: boolean;
}

export interface TrendFit {
  /** The fitted curve's y at `x`, or NaN where it isn't defined (log of x ≤ 0). */
  at: (x: number) => number;
  /** Moving averages: the averaged points, in place of a curve. */
  points?: { x: number; y: number }[];
  /** The coefficients: [a0, a1, ...] for polynomials, [a, b] for the rest. */
  coefficients: number[];
  rSquared: number;
  equation: EquationPart[];
}

/** Solves `matrix · x = rhs` by Gaussian elimination with partial pivoting; null when singular. */
function solve(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const width = n + 1;
  // The augmented matrix, row by row in one flat array.
  const a = new Float64Array(n * width);
  matrix.forEach((row, i) => {
    row.forEach((value, j) => (a[i * width + j] = value));
    a[i * width + n] = rhs[i] ?? 0;
  });
  const get = (row: number, col: number) => a[row * width + col] ?? 0;
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++)
      if (Math.abs(get(row, col)) > Math.abs(get(pivot, col))) pivot = row;
    if (Math.abs(get(pivot, col)) < 1e-300) return null;
    if (pivot !== col)
      for (let k = 0; k < width; k++) {
        const held = get(col, k);
        a[col * width + k] = get(pivot, k);
        a[pivot * width + k] = held;
      }
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = get(row, col) / get(col, col);
      for (let k = col; k < width; k++) a[row * width + k] = get(row, k) - factor * get(col, k);
    }
  }
  return Array.from({ length: n }, (_, i) => get(i, n) / get(i, i));
}

/**
 * Least squares polynomial: coefficients [a0..a_order]. With `intercept`
 * set, a0 is fixed there and the rest fit what's left, as Set Intercept
 * does. x is scaled to ±1 first, so high orders on dates stay solvable.
 */
function polyfit(xs: number[], ys: number[], order: number, intercept?: number): number[] | null {
  const scale = Math.max(...xs.map(Math.abs)) || 1;
  const first = intercept === undefined ? 0 : 1;
  const powers = Array.from({ length: order + 1 - first }, (_, i) => i + first);
  const target = ys.map((y) => y - (intercept ?? 0));
  const normal = powers.map((p) =>
    powers.map((q) => xs.reduce((sum, x) => sum + (x / scale) ** (p + q), 0)),
  );
  const rhs = powers.map((p) =>
    xs.reduce((sum, x, i) => sum + (x / scale) ** p * (target[i] ?? 0), 0),
  );
  const solved = solve(normal, rhs);
  if (!solved) return null;
  const coefficients = Array.from({ length: order + 1 }, () => 0);
  if (intercept !== undefined) coefficients[0] = intercept;
  powers.forEach((p, i) => (coefficients[p] = (solved[i] ?? 0) / scale ** p));
  // Rounding leaves terms like 5E-15 where the fit is exact; a term that
  // moves the curve by less than a trillionth of the data is zero.
  const size = Math.max(...ys.map(Math.abs)) || 1;
  powers.forEach((p) => {
    if (Math.abs((coefficients[p] ?? 0) * scale ** p) < size * 1e-12) coefficients[p] = 0;
  });
  return coefficients;
}

const polyAt = (coefficients: number[], x: number) =>
  coefficients.reduce((sum, a, p) => sum + a * x ** p, 0);

/** R² of fitted values against actual ones; without a free intercept, against zero as LINEST does. */
function rSquared(actual: number[], fitted: number[], centred: boolean): number {
  const mean = centred ? actual.reduce((s, y) => s + y, 0) / actual.length : 0;
  let residual = 0;
  let total = 0;
  actual.forEach((y, i) => {
    residual += (y - (fitted[i] ?? 0)) ** 2;
    total += (y - mean) ** 2;
  });
  return total === 0 ? 1 : 1 - residual / total;
}

/**
 * A coefficient as Excel's trendline label shows it: four decimals with
 * trailing zeros dropped, or scientific (2E-05) for the very small and large.
 */
export function formatCoefficient(value: number): string {
  if (value === 0 || !Number.isFinite(value)) return '0';
  const size = Math.abs(value);
  if (size < 1e-4 || size >= 1e10) {
    const [mantissa = '0', exponent = '0'] = value.toExponential(4).split('e');
    const power = Number(exponent);
    const digits = String(Math.abs(power)).padStart(2, '0');
    return `${String(Number(mantissa))}E${power < 0 ? '-' : '+'}${digits}`;
  }
  return String(Number(value.toFixed(4)));
}

/** A coefficient before its variable: 1 is left out, as "x", and -1 is "-x". */
function factor(value: number, variable: boolean): string {
  const text = formatCoefficient(value);
  if (!variable) return text;
  return text === '1' ? '' : text === '-1' ? '-' : text;
}

/** Joins terms with their signs, as "+ 2x" and "- 2". */
function signed(parts: EquationPart[], value: number, rest: EquationPart[]): void {
  parts.push(
    { text: value < 0 ? ' - ' : ' + ' },
    { text: factor(Math.abs(value), rest.length > 0) },
    ...rest,
  );
}

function polyEquation(coefficients: number[]): EquationPart[] {
  const parts: EquationPart[] = [{ text: 'y = ' }];
  let first = true;
  for (let p = coefficients.length - 1; p >= 0; p--) {
    const a = coefficients[p] ?? 0;
    if (a === 0 && !(first && p === 0)) continue;
    const variable: EquationPart[] =
      p === 0
        ? []
        : p === 1
          ? [{ text: 'x' }]
          : [{ text: 'x' }, { text: String(p), superscript: true }];
    if (first) parts.push({ text: factor(a, variable.length > 0) }, ...variable);
    else signed(parts, a, variable);
    first = false;
  }
  return parts;
}

/** Excel's own name for a trendline, as the legend shows it: "Linear (Sales)". */
export function trendlineName(trend: Trendline, seriesName: string): string {
  if (trend.name) return trend.name;
  const kind = {
    linear: 'Linear',
    exponential: 'Expon.',
    logarithmic: 'Log.',
    polynomial: 'Poly.',
    power: 'Power',
    movingAverage: `${String(trend.period ?? 2)} per. Mov. Avg.`,
  }[trend.type];
  return `${kind} (${seriesName})`;
}

/** R² as the label shows it: "R² = 0.9643". */
export function rSquaredText(fit: TrendFit): string {
  return `R² = ${String(Number(fit.rSquared.toFixed(4)))}`;
}

/** The equation as plain text, exponents after a caret. */
export function equationText(parts: EquationPart[]): string {
  return parts.map((part) => (part.superscript ? `^${part.text}` : part.text)).join('');
}

/**
 * Fits a trendline to points (x, y). Points with no y are skipped; fits
 * that need logs skip nothing but fail (null) on a value they can't take,
 * as Excel then draws no line. Null too with fewer points than the fit needs.
 */
export function fitTrendline(
  trend: Trendline,
  xValues: readonly number[],
  yValues: readonly (number | null)[],
): TrendFit | null {
  const xs: number[] = [];
  const ys: number[] = [];
  yValues.forEach((y, i) => {
    const x = xValues[i];
    if (y === null || !Number.isFinite(y) || x === undefined || !Number.isFinite(x)) return;
    xs.push(x);
    ys.push(y);
  });

  switch (trend.type) {
    case 'movingAverage': {
      const period = Math.max(2, Math.round(trend.period ?? 2));
      if (ys.length < period) return null;
      const points = ys.slice(period - 1).map((_, i) => ({
        x: xs[i + period - 1] ?? 0,
        y: ys.slice(i, i + period).reduce((s, y) => s + y, 0) / period,
      }));
      return { at: () => NaN, points, coefficients: [], rSquared: NaN, equation: [] };
    }
    case 'linear':
    case 'polynomial': {
      const order = trend.type === 'linear' ? 1 : Math.min(6, Math.max(2, trend.order ?? 2));
      if (xs.length < (trend.intercept === undefined ? order + 1 : order)) return null;
      const coefficients = polyfit(xs, ys, order, trend.intercept);
      if (!coefficients) return null;
      const fitted = xs.map((x) => polyAt(coefficients, x));
      return {
        at: (x) => polyAt(coefficients, x),
        coefficients,
        rSquared: rSquared(ys, fitted, trend.intercept === undefined),
        equation: polyEquation(coefficients),
      };
    }
    case 'exponential': {
      if (ys.some((y) => y <= 0) || xs.length < 2) return null;
      const intercept = trend.intercept === undefined ? undefined : Math.log(trend.intercept);
      if (intercept !== undefined && !Number.isFinite(intercept)) return null;
      const fit = polyfit(xs, ys.map(Math.log), 1, intercept);
      if (!fit) return null;
      const [lnA = 0, b = 0] = fit;
      const a = Math.exp(lnA);
      const logs = ys.map(Math.log);
      return {
        at: (x) => a * Math.exp(b * x),
        coefficients: [a, b],
        rSquared: rSquared(
          logs,
          xs.map((x) => lnA + b * x),
          intercept === undefined,
        ),
        equation: [
          { text: `y = ${formatCoefficient(a)}e` },
          { text: `${formatCoefficient(b)}x`, superscript: true },
        ],
      };
    }
    case 'logarithmic': {
      if (xs.some((x) => x <= 0) || xs.length < 2) return null;
      const fit = polyfit(xs.map(Math.log), ys, 1);
      if (!fit) return null;
      const [a = 0, b = 0] = fit;
      const parts: EquationPart[] = [{ text: `y = ${formatCoefficient(b)}ln(x)` }];
      if (a !== 0) signed(parts, a, []);
      return {
        at: (x) => (x > 0 ? a + b * Math.log(x) : NaN),
        coefficients: [a, b],
        rSquared: rSquared(
          ys,
          xs.map((x) => a + b * Math.log(x)),
          true,
        ),
        equation: parts,
      };
    }
    case 'power': {
      if (xs.some((x) => x <= 0) || ys.some((y) => y <= 0) || xs.length < 2) return null;
      const lx = xs.map(Math.log);
      const ly = ys.map(Math.log);
      const fit = polyfit(lx, ly, 1);
      if (!fit) return null;
      const [lnA = 0, b = 0] = fit;
      const a = Math.exp(lnA);
      return {
        at: (x) => (x > 0 ? a * x ** b : NaN),
        coefficients: [a, b],
        rSquared: rSquared(
          ly,
          lx.map((x) => lnA + b * x),
          true,
        ),
        equation: [
          { text: `y = ${formatCoefficient(a)}x` },
          { text: formatCoefficient(b), superscript: true },
        ],
      };
    }
  }
}
