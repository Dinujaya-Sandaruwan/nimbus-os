/**
 * Lumetri's curves: tone curves through the points a colourist places,
 * and hue curves that change saturation, hue or brightness by hue. Points
 * are kept flat, [x0, y0, x1, y1, …], sorted by x, every value 0 to 1.
 * The shader reads them baked into a table, one texel per 8-bit level.
 */
import type { Values } from '../types';

export type CurvePoints = readonly number[];

/** A tone curve that leaves every level as it is. */
export const STRAIGHT: CurvePoints = [0, 0, 1, 1];

/** Where a hue curve changes nothing; with no points it sits there throughout. */
export const NEUTRAL = 0.5;

export const TONE_CURVES = ['curveMaster', 'curveRed', 'curveGreen', 'curveBlue'] as const;
export const HUE_CURVES = ['hueSat', 'hueHue', 'hueLuma', 'lumaSat'] as const;

/** Levels in a baked curve. */
export const TABLE_SIZE = 256;

/** The points as [x, y] pairs. */
export function pairs(points: CurvePoints): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < points.length; i += 2) out.push([points[i] ?? 0, points[i + 1] ?? 0]);
  return out;
}

/**
 * A smooth curve through the points that never overshoots between them
 * (monotone cubic, Fritsch–Carlson), flat past the first and last.
 */
function smooth(points: [number, number][]): (x: number) => number {
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const first = ys[0] ?? 0;
  const last = ys[n - 1] ?? 0;
  if (n < 2) return () => first;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = Math.max(1e-6, (xs[i + 1] ?? 0) - (xs[i] ?? 0));
    d.push(((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / dx);
  }
  const m = xs.map((_, i) => {
    if (i === 0) return d[0] ?? 0;
    if (i === n - 1) return d[n - 2] ?? 0;
    const before = d[i - 1] ?? 0;
    const after = d[i] ?? 0;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  for (let i = 0; i < n - 1; i++) {
    const slope = d[i] ?? 0;
    if (slope === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = (m[i] ?? 0) / slope;
    const b = (m[i + 1] ?? 0) / slope;
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * slope;
      m[i + 1] = t * b * slope;
    }
  }
  return (x) => {
    if (x <= (xs[0] ?? 0)) return first;
    if (x >= (xs[n - 1] ?? 0)) return last;
    let i = 0;
    while (i < n - 2 && x > (xs[i + 1] ?? 0)) i++;
    const x0 = xs[i] ?? 0;
    const h = Math.max(1e-6, (xs[i + 1] ?? 0) - x0);
    const t = (x - x0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * (ys[i] ?? 0) +
      (t3 - 2 * t2 + t) * h * (m[i] ?? 0) +
      (-2 * t3 + 3 * t2) * (ys[i + 1] ?? 0) +
      (t3 - t2) * h * (m[i + 1] ?? 0)
    );
  };
}

/** A tone curve: each level in, the level out. No points is straight. */
export function toneCurve(points: CurvePoints): (x: number) => number {
  const at = pairs(points);
  if (at.length === 0) return (x) => x;
  const curve = smooth(at);
  return (x) => Math.min(1, Math.max(0, curve(x)));
}

/**
 * A hue curve, which wraps round from violet back to red: each hue in
 * turns, the curve's value there, NEUTRAL where it changes nothing.
 */
export function hueCurve(points: CurvePoints): (hue: number) => number {
  const at = pairs(points);
  if (at.length === 0) return () => NEUTRAL;
  // The points again a turn either side, so the curve runs smoothly across red.
  const curve = smooth([
    ...at.map(([x, y]): [number, number] => [x - 1, y]),
    ...at,
    ...at.map(([x, y]): [number, number] => [x + 1, y]),
  ]);
  return (hue) => Math.min(1, Math.max(0, curve(hue - Math.floor(hue))));
}

/**
 * Luma vs Saturation: like a hue curve it sits at NEUTRAL with no
 * points, but it runs from black to white without wrapping.
 */
export function levelCurve(points: CurvePoints): (x: number) => number {
  const at = pairs(points);
  if (at.length === 0) return () => NEUTRAL;
  const curve = smooth(at);
  return (x) => Math.min(1, Math.max(0, curve(x)));
}

const pointsOf = (v: Values, key: string): CurvePoints => {
  const value = v[key];
  return typeof value === 'object' ? value : [];
};

/** Whether any curve changes the picture, so the shader can skip them. */
export function curvesInUse(v: Values): boolean {
  return (
    TONE_CURVES.some((key) => {
      const at = pairs(pointsOf(v, key));
      return at.some(([x, y]) => Math.abs(x - y) > 1e-4);
    }) || HUE_CURVES.some((key) => pairs(pointsOf(v, key)).some(([, y]) => y !== NEUTRAL))
  );
}

const baked = new Map<string, Float32Array>();

/**
 * The curves baked for the shader: TABLE_SIZE texels by two rows. Row 0
 * holds the red, green, blue and master tone curves; row 1 Hue vs
 * Saturation, Hue vs Hue, Hue vs Luma and Luma vs Saturation. The same
 * curves give back the same array, so its texture is reused.
 */
export function curveTable(v: Values): Float32Array {
  const keys = [...TONE_CURVES, ...HUE_CURVES];
  const id = JSON.stringify(keys.map((key) => pointsOf(v, key)));
  const found = baked.get(id);
  if (found) return found;
  const [master, red, green, blue] = TONE_CURVES.map((key) => toneCurve(pointsOf(v, key)));
  const [hueSat, hueHue, hueLuma] = HUE_CURVES.slice(0, 3).map((key) => hueCurve(pointsOf(v, key)));
  const lumaSat = levelCurve(pointsOf(v, 'lumaSat'));
  const table = new Float32Array(TABLE_SIZE * 2 * 4);
  for (let i = 0; i < TABLE_SIZE; i++) {
    const x = i / (TABLE_SIZE - 1);
    const tone = [red, green, blue, master];
    const hue = [hueSat, hueHue, hueLuma, lumaSat];
    for (let c = 0; c < 4; c++) {
      table[i * 4 + c] = tone[c]?.(x) ?? x;
      table[(TABLE_SIZE + i) * 4 + c] = hue[c]?.(x) ?? NEUTRAL;
    }
  }
  if (baked.size >= 32) baked.clear();
  baked.set(id, table);
  return table;
}
