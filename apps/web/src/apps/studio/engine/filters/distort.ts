/**
 * Distortions. Each one maps every output pixel back to a spot in the
 * source, which is read with bilinear filtering.
 */
import { clonePixels, premultiply, unpremultiply, type Pixels } from '../pixels';
import { sampleInto } from './blur';

/** Where to read from for output pixel (x, y); null leaves it transparent. */
type Mapping = (x: number, y: number) => [number, number] | null;

export function warp(pixels: Pixels, map: Mapping): Pixels {
  const { width, height } = pixels;
  const values = premultiply(pixels);
  const out = new Float32Array(values.length);
  const sample = new Float32Array(4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = map(x, y);
      if (!from) continue;
      const [sx, sy] = from;
      if (sx < -0.5 || sy < -0.5 || sx > width - 0.5 || sy > height - 0.5) continue;
      sampleInto(values, width, height, sx, sy, sample);
      out.set(sample, (y * width + x) * 4);
    }
  }
  return unpremultiply(out, clonePixels(pixels));
}

/** The centre and the radius of the largest circle that fits. */
function circle(pixels: Pixels): { cx: number; cy: number; radius: number } {
  return {
    cx: (pixels.width - 1) / 2,
    cy: (pixels.height - 1) / 2,
    radius: Math.min(pixels.width, pixels.height) / 2,
  };
}

/** Rotates the middle more than the edges, by up to `angle` degrees. */
export function twirl(pixels: Pixels, angle: number): Pixels {
  const { cx, cy, radius } = circle(pixels);
  const turn = (angle * Math.PI) / 180;
  return warp(pixels, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= radius) return [x, y];
    const theta = turn * (1 - d / radius) ** 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
  });
}

/**
 * Squeezes the middle in (positive `amount`, in percent) or pushes it out
 * (negative).
 */
export function pinch(pixels: Pixels, amount: number): Pixels {
  const { cx, cy, radius } = circle(pixels);
  const k = amount / 100;
  return warp(pixels, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= radius || d === 0) return [x, y];
    const t = d / radius;
    // Read from further out to pinch, from further in to bulge.
    const s = Math.sin((Math.PI / 2) * t) ** (-k / 2);
    return [cx + dx * s, cy + dy * s];
  });
}

/** Wraps the picture around a ball; negative `amount` pulls it inside one. */
export function spherize(pixels: Pixels, amount: number): Pixels {
  const { cx, cy, radius } = circle(pixels);
  const k = amount / 100;
  return warp(pixels, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= radius || d === 0) return [x, y];
    const t = d / radius;
    // Where a point at t on a sphere's silhouette would be, flattened.
    const sphere = Math.asin(t) / (Math.PI / 2);
    const inverse = Math.sin((t * Math.PI) / 2);
    const target = k >= 0 ? t + (sphere - t) * k : t + (inverse - t) * -k;
    const s = target / t;
    return [cx + dx * s, cy + dy * s];
  });
}

/** Waves along both axes: `size` is the wavelength, `amount` the height. */
export function ripple(pixels: Pixels, amount: number, size: number): Pixels {
  const wavelength = Math.max(2, size);
  return warp(pixels, (x, y) => [
    x + Math.sin((y / wavelength) * 2 * Math.PI) * amount,
    y + Math.sin((x / wavelength) * 2 * Math.PI) * amount,
  ]);
}

/** Rings spreading out from the middle, like a stone dropped in a pond. */
export function zigzag(pixels: Pixels, amount: number, ridges: number): Pixels {
  const { cx, cy, radius } = circle(pixels);
  const k = amount / 100;
  const n = Math.max(1, ridges);
  return warp(pixels, (x, y) => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= radius || d === 0) return [x, y];
    const t = d / radius;
    const shift = Math.sin(t * n * 2 * Math.PI) * k * (radius / n) * 0.5 * (1 - t);
    const s = (d + shift) / d;
    return [cx + dx * s, cy + dy * s];
  });
}

/** Turns rectangular coordinates into polar ones, or back. */
export function polarCoordinates(pixels: Pixels, toPolar: boolean): Pixels {
  const { width, height } = pixels;
  const cx = width / 2;
  const cy = height / 2;
  const maxRadius = Math.hypot(cx, cy);
  return warp(pixels, (x, y) => {
    if (toPolar) {
      const dx = x - cx;
      const dy = y - cy;
      const angle = Math.atan2(dx, -dy);
      const u = ((angle + Math.PI) / (2 * Math.PI)) * width;
      const v = (Math.hypot(dx, dy) / maxRadius) * height;
      return [(u + width / 2) % width, v];
    }
    const angle = (x / width) * 2 * Math.PI - Math.PI;
    const d = (y / height) * maxRadius;
    return [cx + Math.sin(angle) * d, cy - Math.cos(angle) * d];
  });
}

/** Shifts rows by a sine of their position, like a flag in the wind. */
export function wave(pixels: Pixels, amplitude: number, wavelength: number, phase = 0): Pixels {
  const length = Math.max(2, wavelength);
  const offset = (phase * Math.PI) / 180;
  return warp(pixels, (x, y) => [x + Math.sin((y / length) * 2 * Math.PI + offset) * amplitude, y]);
}

/** Bulges the whole picture through a lens (barrel) or pinches it (pincushion). */
export function lensDistortion(pixels: Pixels, amount: number): Pixels {
  const { width, height } = pixels;
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const norm = Math.hypot(cx, cy) || 1;
  const k = -amount / 100;
  return warp(pixels, (x, y) => {
    const dx = (x - cx) / norm;
    const dy = (y - cy) / norm;
    const s = 1 + k * (dx * dx + dy * dy);
    return [cx + dx * s * norm, cy + dy * s * norm];
  });
}
