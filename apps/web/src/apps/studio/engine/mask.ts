/**
 * Masks: one byte of coverage per pixel, used for selections and layer
 * masks. 255 is fully selected, 0 not at all.
 */
import type { Point, Rect } from './pixels';

export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

export type CombineMode = 'replace' | 'add' | 'subtract' | 'intersect';

export function createMask(width: number, height: number, value = 0): Mask {
  const data = new Uint8Array(width * height);
  if (value) data.fill(value);
  return { width, height, data };
}

export function cloneMask(mask: Mask): Mask {
  return { width: mask.width, height: mask.height, data: mask.data.slice() };
}

export function isMaskEmpty(mask: Mask): boolean {
  return !mask.data.some((v) => v > 0);
}

/** Rectangle, clipped to the mask. Fractional edges are partly covered. */
export function rectMask(width: number, height: number, rect: Rect): Mask {
  const mask = createMask(width, height);
  const x0 = rect.x;
  const y0 = rect.y;
  const x1 = rect.x + rect.width;
  const y1 = rect.y + rect.height;
  const cover = (a0: number, a1: number, p: number): number =>
    Math.max(0, Math.min(p + 1, a1) - Math.max(p, a0));
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(height, Math.ceil(y1)); y++) {
    const cy = cover(y0, y1, y);
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(width, Math.ceil(x1)); x++) {
      mask.data[y * width + x] = Math.round(cy * cover(x0, x1, x) * 255);
    }
  }
  return mask;
}

/** Ellipse inscribed in `rect`, with a one-pixel antialiased edge. */
export function ellipseMask(width: number, height: number, rect: Rect): Mask {
  const mask = createMask(width, height);
  const a = rect.width / 2;
  const b = rect.height / 2;
  if (a <= 0 || b <= 0) return mask;
  const cx = rect.x + a;
  const cy = rect.y + b;
  for (
    let y = Math.max(0, Math.floor(rect.y));
    y < Math.min(height, Math.ceil(rect.y + rect.height));
    y++
  ) {
    const dy = y + 0.5 - cy;
    for (
      let x = Math.max(0, Math.floor(rect.x));
      x < Math.min(width, Math.ceil(rect.x + rect.width));
      x++
    ) {
      const dx = x + 0.5 - cx;
      const f = (dx * dx) / (a * a) + (dy * dy) / (b * b) - 1;
      // Distance to the edge ≈ f / |∇f|.
      const gx = (2 * dx) / (a * a);
      const gy = (2 * dy) / (b * b);
      const gradient = Math.hypot(gx, gy) || 1;
      const coverage = Math.min(1, Math.max(0, 0.5 - f / gradient));
      mask.data[y * width + x] = Math.round(coverage * 255);
    }
  }
  return mask;
}

/**
 * Polygon (closed automatically), filled even–odd. Each row is sampled on
 * four sub-rows with exact horizontal coverage, for smooth edges.
 */
export function polygonMask(width: number, height: number, points: Point[]): Mask {
  const mask = createMask(width, height);
  if (points.length < 3) return mask;
  const SUB = 4;
  const row = new Float32Array(width + 1);
  const crossings: number[] = [];
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const top = Math.max(0, Math.floor(minY));
  const bottom = Math.min(height - 1, Math.ceil(maxY));
  for (let y = top; y <= bottom; y++) {
    row.fill(0);
    for (let s = 0; s < SUB; s++) {
      const sy = y + (s + 0.5) / SUB;
      crossings.length = 0;
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        if (!a || !b) continue;
        if ((a.y <= sy && b.y > sy) || (b.y <= sy && a.y > sy)) {
          crossings.push(a.x + ((sy - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
      }
      crossings.sort((p, q) => p - q);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const x0 = Math.max(0, crossings[i] ?? 0);
        const x1 = Math.min(width, crossings[i + 1] ?? 0);
        if (x1 <= x0) continue;
        const first = Math.floor(x0);
        const last = Math.floor(x1);
        if (first === last) {
          row[first] = (row[first] ?? 0) + (x1 - x0);
          continue;
        }
        row[first] = (row[first] ?? 0) + (first + 1 - x0);
        for (let x = first + 1; x < last; x++) row[x] = (row[x] ?? 0) + 1;
        if (last < width) row[last] = (row[last] ?? 0) + (x1 - last);
      }
    }
    for (let x = 0; x < width; x++) {
      mask.data[y * width + x] = Math.round(Math.min(1, (row[x] ?? 0) / SUB) * 255);
    }
  }
  return mask;
}

/** Combines a new shape with an existing selection (the new shape wins for replace). */
export function combineMasks(base: Mask | null, shape: Mask, mode: CombineMode): Mask {
  if (!base || mode === 'replace') return cloneMask(shape);
  const out = cloneMask(base);
  const a = out.data;
  const b = shape.data;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (mode === 'add') a[i] = x + y - Math.round((x * y) / 255);
    else if (mode === 'subtract') a[i] = Math.round((x * (255 - y)) / 255);
    else a[i] = Math.round((x * y) / 255);
  }
  return out;
}

export function invertMask(mask: Mask): Mask {
  const out = cloneMask(mask);
  for (let i = 0; i < out.data.length; i++) out.data[i] = 255 - (out.data[i] ?? 0);
  return out;
}

/** Smallest rectangle holding every covered pixel, or null if none is. */
export function maskBounds(mask: Mask, threshold = 1): Rect | null {
  const { width, height, data } = mask;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if ((data[row + x] ?? 0) < threshold) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Moves the mask's contents; what moves off the edge is lost. */
export function translateMask(mask: Mask, dx: number, dy: number): Mask {
  const { width, height } = mask;
  const out = createMask(width, height);
  const ox = Math.round(dx);
  const oy = Math.round(dy);
  for (let y = 0; y < height; y++) {
    const sy = y - oy;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < width; x++) {
      const sx = x - ox;
      if (sx < 0 || sx >= width) continue;
      out.data[y * width + x] = mask.data[sy * width + sx] ?? 0;
    }
  }
  return out;
}

/** The part of a mask under `rect`, with anything outside it uncovered. */
export function cropMask(mask: Mask, rect: Rect): Mask {
  const out = createMask(rect.width, rect.height);
  for (let y = 0; y < rect.height; y++) {
    const sy = y + rect.y;
    if (sy < 0 || sy >= mask.height) continue;
    for (let x = 0; x < rect.width; x++) {
      const sx = x + rect.x;
      if (sx < 0 || sx >= mask.width) continue;
      out.data[y * rect.width + x] = mask.data[sy * mask.width + sx] ?? 0;
    }
  }
  return out;
}

/** Resamples a mask to a new size (bilinear). */
export function resizeMask(mask: Mask, width: number, height: number): Mask {
  const out = createMask(width, height);
  const sx = mask.width / width;
  const sy = mask.height / height;
  for (let y = 0; y < height; y++) {
    const fy = Math.min(mask.height - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(mask.height - 1, y0 + 1);
    const ty = fy - y0;
    for (let x = 0; x < width; x++) {
      const fx = Math.min(mask.width - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(mask.width - 1, x0 + 1);
      const tx = fx - x0;
      const at = (xx: number, yy: number): number => mask.data[yy * mask.width + xx] ?? 0;
      const top = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * tx;
      const bottom = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * tx;
      out.data[y * width + x] = Math.round(top + (bottom - top) * ty);
    }
  }
  return out;
}

/** Coverage of a pixel, 0 outside the mask. */
export function maskAt(mask: Mask, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= mask.width || y >= mask.height) return 0;
  return mask.data[y * mask.width + x] ?? 0;
}
