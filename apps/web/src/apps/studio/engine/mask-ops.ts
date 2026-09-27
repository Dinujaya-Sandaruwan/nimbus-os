/**
 * Selection refinements (feather, expand, contract, border, smooth),
 * selections made from the image, and the outline for marching ants.
 */
import { luminance } from './color';
import { gaussianValues } from './filters/blur';
import { cloneMask, createMask, type Mask } from './mask';
import type { Pixels } from './pixels';

export function featherMask(mask: Mask, radius: number): Mask {
  if (radius <= 0) return cloneMask(mask);
  const values = Float32Array.from(mask.data);
  gaussianValues(values, mask.width, mask.height, 1, radius / 2);
  const out = createMask(mask.width, mask.height);
  for (let i = 0; i < values.length; i++) out.data[i] = Math.round(values[i] ?? 0);
  return out;
}

/** Squared distance transform of one line (Felzenszwalb & Huttenlocher). */
function distance1d(
  f: Float64Array,
  n: number,
  d: Float64Array,
  v: Int32Array,
  z: Float64Array,
): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  // Where parabola q overtakes the one rooted at v[k].
  const cross = (q: number): number => {
    const p = v[k] ?? 0;
    return ((f[q] ?? 0) + q * q - ((f[p] ?? 0) + p * p)) / (2 * q - 2 * p);
  };
  for (let q = 1; q < n; q++) {
    let s = cross(q);
    // z[0] is −∞, so this stops at k = 0 at the latest.
    while (s <= (z[k] ?? -Infinity)) {
      k--;
      s = cross(q);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] ?? 0) < q) k++;
    const p = v[k] ?? 0;
    d[q] = (q - p) * (q - p) + (f[p] ?? 0);
  }
}

/**
 * Euclidean distance from each pixel to the nearest one where `inside`
 * is true (0 for those pixels themselves).
 */
export function distanceTransform(
  width: number,
  height: number,
  inside: (i: number) => boolean,
): Float32Array {
  const INF = 1e20;
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const grid = new Float64Array(width * height);
  for (let i = 0; i < grid.length; i++) grid[i] = inside(i) ? 0 : INF;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) f[y] = grid[y * width + x] ?? INF;
    distance1d(f, height, d, v, z);
    for (let y = 0; y < height; y++) grid[y * width + x] = d[y] ?? INF;
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) f[x] = grid[y * width + x] ?? INF;
    distance1d(f, width, d, v, z);
    for (let x = 0; x < width; x++) out[y * width + x] = Math.sqrt(d[x] ?? INF);
  }
  return out;
}

/** Grows the selection outward by `radius` pixels, with a soft edge. */
export function expandMask(mask: Mask, radius: number): Mask {
  if (radius <= 0) return cloneMask(mask);
  const distance = distanceTransform(mask.width, mask.height, (i) => (mask.data[i] ?? 0) >= 128);
  const out = cloneMask(mask);
  for (let i = 0; i < out.data.length; i++) {
    const grown = Math.min(1, Math.max(0, radius + 1 - (distance[i] ?? 0)));
    out.data[i] = Math.max(out.data[i] ?? 0, Math.round(grown * 255));
  }
  return out;
}

/** Shrinks the selection inward by `radius` pixels. */
export function contractMask(mask: Mask, radius: number): Mask {
  if (radius <= 0) return cloneMask(mask);
  const distance = distanceTransform(mask.width, mask.height, (i) => (mask.data[i] ?? 0) < 128);
  const out = cloneMask(mask);
  for (let i = 0; i < out.data.length; i++) {
    const kept = Math.min(1, Math.max(0, (distance[i] ?? 0) - radius));
    out.data[i] = Math.min(out.data[i] ?? 0, Math.round(kept * 255));
  }
  return out;
}

/** A band `width` pixels wide centred on the selection's edge. */
export function borderMask(mask: Mask, width: number): Mask {
  const half = Math.max(0.5, width / 2);
  const outer = expandMask(mask, half);
  const inner = contractMask(mask, half);
  const out = createMask(mask.width, mask.height);
  for (let i = 0; i < out.data.length; i++) {
    out.data[i] = Math.max(0, (outer.data[i] ?? 0) - (inner.data[i] ?? 0));
  }
  return out;
}

export type StrokeLocation = 'inside' | 'center' | 'outside';

/** Edit › Stroke: a band `width` pixels wide inside, across or outside the edge. */
export function strokeMask(mask: Mask, width: number, location: StrokeLocation): Mask {
  if (location === 'center') return borderMask(mask, width);
  const outer = location === 'outside' ? expandMask(mask, width) : mask;
  const inner = location === 'outside' ? mask : contractMask(mask, width);
  const out = createMask(mask.width, mask.height);
  for (let i = 0; i < out.data.length; i++) {
    out.data[i] = Math.max(0, (outer.data[i] ?? 0) - (inner.data[i] ?? 0));
  }
  return out;
}

/** Rounds off corners and removes specks smaller than `radius`. */
export function smoothMask(mask: Mask, radius: number): Mask {
  if (radius <= 0) return cloneMask(mask);
  const blurred = featherMask(mask, radius * 2);
  // Re-sharpen around the middle so the edge stays crisp but rounded.
  for (let i = 0; i < blurred.data.length; i++) {
    const v = ((blurred.data[i] ?? 0) - 128) * 4 + 128;
    blurred.data[i] = Math.min(255, Math.max(0, Math.round(v)));
  }
  return blurred;
}

/** Selects by opacity (Ctrl-clicking a layer thumbnail). */
export function maskFromAlpha(pixels: Pixels): Mask {
  const out = createMask(pixels.width, pixels.height);
  for (let i = 0; i < out.data.length; i++) out.data[i] = pixels.data[i * 4 + 3] ?? 0;
  return out;
}

export type ColorRangeTarget = 'sampled' | 'highlights' | 'midtones' | 'shadows' | 'skin';

/**
 * Selects pixels near a colour (or a tonal range). `fuzziness` (0–200)
 * widens the soft edge around the match.
 */
export function colorRangeMask(
  pixels: Pixels,
  target: ColorRangeTarget,
  fuzziness: number,
  color: { r: number; g: number; b: number } = { r: 0, g: 0, b: 0 },
): Mask {
  const out = createMask(pixels.width, pixels.height);
  const { data } = pixels;
  const soft = Math.max(1, fuzziness);
  for (let p = 0; p < out.data.length; p++) {
    const i = p * 4;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    let amount: number;
    if (target === 'sampled') {
      const d = Math.hypot(r - color.r, g - color.g, b - color.b) / Math.sqrt(3);
      amount = 1 - d / soft;
    } else if (target === 'skin') {
      // Hue and chroma typical of skin in RGB.
      const warm = r > g && g > b && r - b > 15;
      const d = Math.abs((r - g) / Math.max(1, r - b) - 0.45) * 255;
      amount = warm ? 1 - d / soft : 0;
    } else {
      const l = luminance(r, g, b);
      const centre = target === 'highlights' ? 230 : target === 'shadows' ? 25 : 128;
      const reach = target === 'midtones' ? 50 : 40;
      amount = 1 - Math.max(0, Math.abs(l - centre) - reach) / soft;
    }
    out.data[p] = Math.round(Math.min(1, Math.max(0, amount)) * 255);
  }
  return out;
}

export interface WandOptions {
  /** How far (0–255) a colour may differ from the clicked one. */
  tolerance: number;
  /** Only pixels connected to the clicked one, or every match in the image. */
  contiguous: boolean;
  /** Smooth the edge by half a pixel. */
  antialias: boolean;
}

/** Selects pixels like the one at (x, y), as the Magic Wand and Bucket do. */
export function magicWand(pixels: Pixels, x: number, y: number, options: WandOptions): Mask {
  const { width, height, data } = pixels;
  const out = createMask(width, height);
  const sx = Math.floor(x);
  const sy = Math.floor(y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return out;
  const s = (sy * width + sx) * 4;
  const sr = data[s] ?? 0;
  const sg = data[s + 1] ?? 0;
  const sb = data[s + 2] ?? 0;
  const sa = data[s + 3] ?? 0;
  const tolerance = options.tolerance;
  const matches = (p: number): boolean => {
    const i = p * 4;
    return (
      Math.abs((data[i] ?? 0) - sr) <= tolerance &&
      Math.abs((data[i + 1] ?? 0) - sg) <= tolerance &&
      Math.abs((data[i + 2] ?? 0) - sb) <= tolerance &&
      Math.abs((data[i + 3] ?? 0) - sa) <= tolerance
    );
  };
  if (!options.contiguous) {
    for (let p = 0; p < out.data.length; p++) if (matches(p)) out.data[p] = 255;
  } else {
    // Scanline flood fill.
    const stack: number[] = [sx, sy];
    while (stack.length) {
      const py = stack.pop() ?? 0;
      const px = stack.pop() ?? 0;
      const row = py * width;
      if (out.data[row + px] || !matches(row + px)) continue;
      let left = px;
      while (left > 0 && !out.data[row + left - 1] && matches(row + left - 1)) left--;
      let right = px;
      while (right < width - 1 && !out.data[row + right + 1] && matches(row + right + 1)) right++;
      for (let xx = left; xx <= right; xx++) out.data[row + xx] = 255;
      for (const ny of [py - 1, py + 1]) {
        if (ny < 0 || ny >= height) continue;
        const nrow = ny * width;
        let inRun = false;
        for (let xx = left; xx <= right; xx++) {
          const open = !out.data[nrow + xx] && matches(nrow + xx);
          if (open && !inRun) stack.push(xx, ny);
          inRun = open;
        }
      }
    }
  }
  return options.antialias ? antialiasMask(out) : out;
}

/** Softens a hard-edged mask's edge pixels by their neighbours. */
export function antialiasMask(mask: Mask): Mask {
  const { width, height, data } = mask;
  const out = cloneMask(mask);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const v = data[i] ?? 0;
      let sum = v * 4;
      let n = 4;
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ] as const) {
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
        sum += data[yy * width + xx] ?? 0;
        n++;
      }
      const avg = sum / n;
      // Only edges change; flat areas average to themselves.
      out.data[i] = Math.round(v === 255 ? Math.max(avg, 128) : Math.min(avg, 127));
    }
  }
  return out;
}

/**
 * The edge between selected (≥ 50%) and unselected pixels as line
 * segments x0, y0, x1, y1 on pixel corners, with straight runs merged.
 */
export function maskOutline(mask: Mask): Float32Array {
  const { width, height, data } = mask;
  const on = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && (data[y * width + x] ?? 0) >= 128;
  const segments: number[] = [];
  // Horizontal edges, between row y − 1 and row y.
  for (let y = 0; y <= height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const edge = x < width && on(x, y) !== on(x, y - 1);
      if (edge && start < 0) start = x;
      if (!edge && start >= 0) {
        segments.push(start, y, x, y);
        start = -1;
      }
    }
  }
  // Vertical edges, between column x − 1 and column x.
  for (let x = 0; x <= width; x++) {
    let start = -1;
    for (let y = 0; y <= height; y++) {
      const edge = y < height && on(x, y) !== on(x - 1, y);
      if (edge && start < 0) start = y;
      if (!edge && start >= 0) {
        segments.push(x, start, x, y);
        start = -1;
      }
    }
  }
  return Float32Array.from(segments);
}
