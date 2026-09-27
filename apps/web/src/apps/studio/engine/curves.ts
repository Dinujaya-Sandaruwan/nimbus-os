/**
 * Tone curves: a few points a user drags, joined by a smooth (natural
 * cubic) spline, and turned into a 256-entry lookup table.
 */

export interface CurvePoint {
  x: number;
  y: number;
}

export const IDENTITY_CURVE: CurvePoint[] = [
  { x: 0, y: 0 },
  { x: 255, y: 255 },
];

/** Points sorted by x, one per x, clamped to 0–255. */
export function normalizeCurve(points: CurvePoint[]): CurvePoint[] {
  const byX = new Map<number, number>();
  for (const p of points) {
    byX.set(Math.round(Math.min(255, Math.max(0, p.x))), Math.min(255, Math.max(0, p.y)));
  }
  const sorted = [...byX].sort((a, b) => a[0] - b[0]).map(([x, y]) => ({ x, y }));
  return sorted.length ? sorted : IDENTITY_CURVE;
}

/**
 * Second derivatives of the natural cubic spline through `points` (sorted,
 * distinct x), by the tridiagonal algorithm.
 */
function secondDerivatives(points: CurvePoint[]): number[] {
  const n = points.length;
  const m = new Array<number>(n).fill(0);
  if (n < 3) return m;
  const u = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    if (!prev || !cur || !next) continue;
    const sig = (cur.x - prev.x) / (next.x - prev.x);
    const p = sig * (m[i - 1] ?? 0) + 2;
    m[i] = (sig - 1) / p;
    const slope = (next.y - cur.y) / (next.x - cur.x) - (cur.y - prev.y) / (cur.x - prev.x);
    u[i] = ((6 * slope) / (next.x - prev.x) - sig * (u[i - 1] ?? 0)) / p;
  }
  m[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) m[i] = (m[i] ?? 0) * (m[i + 1] ?? 0) + (u[i] ?? 0);
  return m;
}

/** The curve's value at every input level, unclamped (for drawing it). */
export function curveValues(input: CurvePoint[]): Float32Array {
  const points = normalizeCurve(input);
  const m = secondDerivatives(points);
  const out = new Float32Array(256);
  const first = points[0] ?? { x: 0, y: 0 };
  const last = points[points.length - 1] ?? { x: 255, y: 255 };
  let k = 0;
  for (let x = 0; x < 256; x++) {
    if (x <= first.x) {
      out[x] = first.y;
      continue;
    }
    if (x >= last.x) {
      out[x] = last.y;
      continue;
    }
    while (k < points.length - 2 && x > (points[k + 1]?.x ?? 255)) k++;
    const a = points[k] ?? first;
    const b = points[k + 1] ?? last;
    const h = b.x - a.x;
    const t = (x - a.x) / h;
    const s = 1 - t;
    out[x] =
      s * a.y +
      t * b.y +
      (((s * s * s - s) * (m[k] ?? 0) + (t * t * t - t) * (m[k + 1] ?? 0)) * h * h) / 6;
  }
  return out;
}

/** A lookup table for the curve, clamped to 0–255. */
export function curveLut(points: CurvePoint[]): Uint8Array {
  const values = curveValues(points);
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.max(0, Math.min(255, Math.round(values[i] ?? i)));
  return lut;
}

export function isIdentityCurve(points: CurvePoint[]): boolean {
  const lut = curveLut(points);
  for (let i = 0; i < 256; i++) if (lut[i] !== i) return false;
  return true;
}
