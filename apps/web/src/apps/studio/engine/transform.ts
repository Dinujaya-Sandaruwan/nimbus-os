/**
 * Geometry for pixels: resizing with proper filtering, quarter turns and
 * flips, and free transforms that map a rectangle onto any four corners
 * (scale, rotate, skew, distort and perspective are all that).
 */
import { createPixels, type Pixels, type Point } from './pixels';

export type Interpolation = 'nearest' | 'bilinear' | 'bicubic';

/** Area averaging along one axis, for shrinking without aliasing. */
function shrinkAxis(
  src: Float32Array,
  w: number,
  h: number,
  size: number,
  horizontal: boolean,
): Float32Array {
  const length = horizontal ? w : h;
  const across = horizontal ? h : w;
  const out = new Float32Array((horizontal ? size * h : w * size) * 4);
  const scale = length / size;
  for (let a = 0; a < across; a++) {
    for (let o = 0; o < size; o++) {
      const start = o * scale;
      const end = start + scale;
      const acc = [0, 0, 0, 0];
      for (let s = Math.floor(start); s < Math.ceil(end); s++) {
        const weight = Math.min(end, s + 1) - Math.max(start, s);
        const i = (horizontal ? a * w + s : s * w + a) * 4;
        for (let c = 0; c < 4; c++) acc[c] = (acc[c] ?? 0) + (src[i + c] ?? 0) * weight;
      }
      const j = (horizontal ? a * size + o : o * w + a) * 4;
      for (let c = 0; c < 4; c++) out[j + c] = (acc[c] ?? 0) / scale;
    }
  }
  return out;
}

function toPremultiplied(pixels: Pixels): Float32Array {
  const out = new Float32Array(pixels.data.length);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const a = (data[i + 3] ?? 0) / 255;
    out[i] = (data[i] ?? 0) * a;
    out[i + 1] = (data[i + 1] ?? 0) * a;
    out[i + 2] = (data[i + 2] ?? 0) * a;
    out[i + 3] = data[i + 3] ?? 0;
  }
  return out;
}

function fromPremultiplied(values: Float32Array, width: number, height: number): Pixels {
  const out = createPixels(width, height);
  for (let i = 0; i < values.length; i += 4) {
    const alpha = values[i + 3] ?? 0;
    if (alpha <= 0) continue;
    const k = 255 / alpha;
    out.data[i] = (values[i] ?? 0) * k;
    out.data[i + 1] = (values[i + 1] ?? 0) * k;
    out.data[i + 2] = (values[i + 2] ?? 0) * k;
    out.data[i + 3] = alpha;
  }
  return out;
}

function cubic(t: number): number {
  // Catmull–Rom-like kernel (a = -0.5), as Photoshop's "Bicubic".
  const x = Math.abs(t);
  if (x < 1) return 1.5 * x ** 3 - 2.5 * x ** 2 + 1;
  if (x < 2) return -0.5 * x ** 3 + 2.5 * x ** 2 - 4 * x + 2;
  return 0;
}

/**
 * Samples premultiplied values at a fractional position into `out`.
 * Beyond the edges the nearest edge pixel repeats.
 */
export function samplePremultiplied(
  values: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  method: Interpolation,
  out: Float32Array,
): void {
  out.fill(0);
  const fetch = (px: number, py: number, weight: number): void => {
    if (weight === 0) return;
    const cx = px < 0 ? 0 : px >= width ? width - 1 : px;
    const cy = py < 0 ? 0 : py >= height ? height - 1 : py;
    const i = (cy * width + cx) * 4;
    for (let c = 0; c < 4; c++) out[c] = (out[c] ?? 0) + (values[i + c] ?? 0) * weight;
  };
  if (method === 'nearest') {
    fetch(Math.floor(x), Math.floor(y), 1);
    return;
  }
  const fx = x - 0.5;
  const fy = y - 0.5;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  if (method === 'bilinear') {
    fetch(x0, y0, (1 - tx) * (1 - ty));
    fetch(x0 + 1, y0, tx * (1 - ty));
    fetch(x0, y0 + 1, (1 - tx) * ty);
    fetch(x0 + 1, y0 + 1, tx * ty);
    return;
  }
  for (let j = -1; j <= 2; j++) {
    const wy = cubic(j - ty);
    for (let i = -1; i <= 2; i++) fetch(x0 + i, y0 + j, cubic(i - tx) * wy);
  }
  // The cubic kernel overshoots; keep colour within what alpha allows.
  const alpha = Math.max(0, Math.min(255, out[3] ?? 0));
  out[3] = alpha;
  for (let c = 0; c < 3; c++) out[c] = Math.max(0, Math.min(alpha, out[c] ?? 0));
}

/** Resizes an image: area averaging to shrink, interpolation to enlarge. */
export function resizePixels(
  pixels: Pixels,
  width: number,
  height: number,
  method: Interpolation = 'bicubic',
): Pixels {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  let values = toPremultiplied(pixels);
  let cw = pixels.width;
  let ch = pixels.height;
  if (method !== 'nearest') {
    if (w < cw) {
      values = shrinkAxis(values, cw, ch, w, true);
      cw = w;
    }
    if (h < ch) {
      values = shrinkAxis(values, cw, ch, h, false);
      ch = h;
    }
    if (cw === w && ch === h) return fromPremultiplied(values, w, h);
  }
  const out = new Float32Array(w * h * 4);
  const sample = new Float32Array(4);
  const sx = cw / w;
  const sy = ch / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      samplePremultiplied(values, cw, ch, (x + 0.5) * sx, (y + 0.5) * sy, method, sample);
      out.set(sample, (y * w + x) * 4);
    }
  }
  return fromPremultiplied(out, w, h);
}

/** Quarter turns clockwise (1, 2 or 3). */
export function rotateQuarter(pixels: Pixels, turns: number): Pixels {
  const t = ((turns % 4) + 4) % 4;
  const { width, height, data } = pixels;
  const out = createPixels(t % 2 ? height : width, t % 2 ? width : height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [nx, ny] =
        t === 0
          ? [x, y]
          : t === 1
            ? [height - 1 - y, x]
            : t === 2
              ? [width - 1 - x, height - 1 - y]
              : [y, width - 1 - x];
      const from = (y * width + x) * 4;
      out.data.set(data.subarray(from, from + 4), (ny * out.width + nx) * 4);
    }
  }
  return out;
}

export function flipPixels(pixels: Pixels, horizontal: boolean): Pixels {
  const { width, height, data } = pixels;
  const out = createPixels(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = horizontal ? width - 1 - x : x;
      const ny = horizontal ? y : height - 1 - y;
      const from = (y * width + x) * 4;
      out.data.set(data.subarray(from, from + 4), (ny * width + nx) * 4);
    }
  }
  return out;
}

/** A 3×3 projective matrix, row-major. */
export type Matrix3 = [number, number, number, number, number, number, number, number, number];

/** Maps the unit square's corners (0,0) (1,0) (1,1) (0,1) onto a quad. */
export function squareToQuad([p0, p1, p2, p3]: [Point, Point, Point, Point]): Matrix3 {
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  let g = 0;
  let h = 0;
  if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / det;
    h = (dx1 * sy - sx * dy1) / det;
  }
  return [
    p1.x - p0.x + g * p1.x,
    p3.x - p0.x + h * p3.x,
    p0.x,
    p1.y - p0.y + g * p1.y,
    p3.y - p0.y + h * p3.y,
    p0.y,
    g,
    h,
    1,
  ];
}

export function invertMatrix(m: Matrix3): Matrix3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  const k = det === 0 ? 0 : 1 / det;
  return [
    A * k,
    -(b * i - c * h) * k,
    (b * f - c * e) * k,
    B * k,
    (a * i - c * g) * k,
    -(a * f - c * d) * k,
    C * k,
    -(a * h - b * g) * k,
    (a * e - b * d) * k,
  ];
}

export function applyMatrix(m: Matrix3, x: number, y: number): Point {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

export interface Transformed {
  pixels: Pixels;
  /** Where the result's top-left lands, in the quad's coordinates. */
  x: number;
  y: number;
}

/**
 * Warps an image so its corners land on `quad` (top-left, top-right,
 * bottom-right, bottom-left). The result is just big enough to hold it.
 */
export function transformPixels(
  pixels: Pixels,
  quad: [Point, Point, Point, Point],
  method: Interpolation = 'bicubic',
): Transformed {
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  // A little tolerance so rounding noise doesn't add a row.
  const x0 = Math.floor(Math.min(...xs) + 1e-6);
  const y0 = Math.floor(Math.min(...ys) + 1e-6);
  const width = Math.max(1, Math.ceil(Math.max(...xs) - 1e-6) - x0);
  const height = Math.max(1, Math.ceil(Math.max(...ys) - 1e-6) - y0);
  // Shrinking a lot first keeps interpolation from skipping pixels.
  const edge = (a: Point, b: Point): number => Math.hypot(b.x - a.x, b.y - a.y);
  const across = Math.max(edge(quad[0], quad[1]), edge(quad[3], quad[2]));
  const down = Math.max(edge(quad[0], quad[3]), edge(quad[1], quad[2]));
  let source = pixels;
  if (method !== 'nearest' && (across < pixels.width / 2 || down < pixels.height / 2)) {
    source = resizePixels(
      pixels,
      Math.min(pixels.width, Math.ceil(across * 1.5)),
      Math.min(pixels.height, Math.ceil(down * 1.5)),
      'bilinear',
    );
  }
  const values = toPremultiplied(source);
  const inverse = invertMatrix(squareToQuad(quad));
  const out = new Float32Array(width * height * 4);
  const sample = new Float32Array(4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const uv = applyMatrix(inverse, x0 + x + 0.5, y0 + y + 0.5);
      // Distance inside the edge, in output pixels, gives edge coverage.
      const inside = Math.min(uv.x * across, (1 - uv.x) * across, uv.y * down, (1 - uv.y) * down);
      const coverage = method === 'nearest' ? (inside >= 0 ? 1 : 0) : Math.min(1, inside + 0.5);
      if (coverage <= 0) continue;
      samplePremultiplied(
        values,
        source.width,
        source.height,
        uv.x * source.width,
        uv.y * source.height,
        method,
        sample,
      );
      if (coverage < 1) for (let c = 0; c < 4; c++) sample[c] = (sample[c] ?? 0) * coverage;
      out.set(sample, (y * width + x) * 4);
    }
  }
  return { pixels: fromPremultiplied(out, width, height), x: x0, y: y0 };
}

/** The corners of a rectangle turned by `degrees` about a centre and scaled. */
export function rectQuad(
  rect: { x: number; y: number; width: number; height: number },
  options: {
    angle?: number;
    scaleX?: number;
    scaleY?: number;
    skewX?: number;
    skewY?: number;
    cx?: number;
    cy?: number;
  } = {},
): [Point, Point, Point, Point] {
  const { angle = 0, scaleX = 1, scaleY = 1, skewX = 0, skewY = 0 } = options;
  const cx = options.cx ?? rect.x + rect.width / 2;
  const cy = options.cy ?? rect.y + rect.height / 2;
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const tx = Math.tan((skewX * Math.PI) / 180);
  const ty = Math.tan((skewY * Math.PI) / 180);
  const corner = (x: number, y: number): Point => {
    let dx = (x - cx) * scaleX;
    let dy = (y - cy) * scaleY;
    [dx, dy] = [dx + dy * tx, dy + dx * ty];
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  };
  return [
    corner(rect.x, rect.y),
    corner(rect.x + rect.width, rect.y),
    corner(rect.x + rect.width, rect.y + rect.height),
    corner(rect.x, rect.y + rect.height),
  ];
}
