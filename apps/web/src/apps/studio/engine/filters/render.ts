/** Filters that draw something new: clouds, vignettes, lens flare. */
import type { RGB } from '../color';
import { clonePixels, createPixels, random, type Pixels } from '../pixels';

/** Smooth value noise on a lattice of random values. */
function valueNoise(seed: number, size: number): (x: number, y: number) => number {
  const next = random(seed);
  const lattice = new Float32Array(size * size);
  for (let i = 0; i < lattice.length; i++) lattice[i] = next();
  const at = (x: number, y: number): number => {
    const xi = ((x % size) + size) % size;
    const yi = ((y % size) + size) % size;
    return lattice[yi * size + xi] ?? 0;
  };
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    // Smoothstep, so cells join without creases.
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx;
    return top + (bottom - top) * sy;
  };
}

/**
 * Fractal noise between the foreground and background colours. `scale` is
 * the size of the largest billows in pixels; `detail` the number of octaves.
 */
export function renderClouds(
  width: number,
  height: number,
  foreground: RGB,
  background: RGB,
  { scale = 128, detail = 6, seed = 1 }: { scale?: number; detail?: number; seed?: number } = {},
): Pixels {
  const noise = valueNoise(seed, 256);
  const out = createPixels(width, height);
  const octaves = Math.max(1, Math.round(detail));
  let norm = 0;
  for (let o = 0; o < octaves; o++) norm += 0.5 ** o;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let v = 0;
      let frequency = 1 / Math.max(1, scale);
      let weight = 1;
      for (let o = 0; o < octaves; o++) {
        // Offset each octave, so their lattices don't line up.
        v += noise(x * frequency + o * 17.3, y * frequency + o * 31.7) * weight;
        frequency *= 2;
        weight *= 0.5;
      }
      const t = v / norm;
      const i = (y * width + x) * 4;
      out.data[i] = foreground.r + (background.r - foreground.r) * t;
      out.data[i + 1] = foreground.g + (background.g - foreground.g) * t;
      out.data[i + 2] = foreground.b + (background.b - foreground.b) * t;
      out.data[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Darkens (negative `amount`) or lightens the corners. `midpoint` is how
 * far in the effect starts; `roundness` 100 is circular, 0 follows the frame.
 */
export function vignette(
  pixels: Pixels,
  amount: number,
  midpoint = 50,
  feather = 50,
  roundness = 0,
): Pixels {
  const { width, height } = pixels;
  const out = clonePixels(pixels);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const k = amount / 100;
  const start = midpoint / 100;
  const soft = Math.max(0.01, feather / 100);
  const round = roundness / 100;
  const aspect = width / height;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let dx = (x - cx) / (cx || 1);
      let dy = (y - cy) / (cy || 1);
      // Round: measure in a square of the shorter side's units.
      if (aspect > 1) dx = dx * (1 - round) + dx * aspect * round;
      else dy = dy * (1 - round) + (dy / aspect) * round;
      const d = Math.hypot(dx, dy) / Math.SQRT2;
      const t = Math.min(1, Math.max(0, (d - start * 0.8) / soft));
      const e = t * t * (3 - 2 * t) * Math.abs(k);
      if (e === 0) continue;
      const i = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const v = pixels.data[i + c] ?? 0;
        out.data[i + c] = k < 0 ? v * (1 - e) : v + (255 - v) * e;
      }
    }
  }
  return out;
}

/** A bright spot at (x, y) with a halo and ghosts along the line to the centre. */
export function lensFlare(pixels: Pixels, fx: number, fy: number, brightness = 100): Pixels {
  const { width, height } = pixels;
  const out = clonePixels(pixels);
  const size = Math.min(width, height);
  const k = brightness / 100;
  const cx = width / 2;
  const cy = height / 2;
  const ghosts = [
    { t: 0.5, r: 0.04, color: [0.9, 0.6, 0.3], strength: 0.25 },
    { t: 1.2, r: 0.07, color: [0.3, 0.8, 0.5], strength: 0.18 },
    { t: 1.6, r: 0.03, color: [0.5, 0.5, 1], strength: 0.3 },
    { t: 2.1, r: 0.12, color: [0.7, 0.4, 1], strength: 0.12 },
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - fx, y - fy) / size;
      let r = 0;
      let g = 0;
      let b = 0;
      // Core and halo.
      const core = Math.exp(-d * d * 900) * 1.2 + Math.exp(-d * 9) * 0.35;
      r += core;
      g += core * 0.95;
      b += core * 0.85;
      const ring = Math.exp(-((d - 0.16) ** 2) * 5000) * 0.18;
      r += ring * 0.6;
      g += ring * 0.8;
      b += ring;
      for (const ghost of ghosts) {
        const gx = fx + (cx - fx) * ghost.t;
        const gy = fy + (cy - fy) * ghost.t;
        const gd = Math.hypot(x - gx, y - gy) / size;
        const edge = Math.min(1, Math.max(0, (ghost.r - gd) * 200));
        const v = edge * ghost.strength;
        r += v * (ghost.color[0] ?? 0);
        g += v * (ghost.color[1] ?? 0);
        b += v * (ghost.color[2] ?? 0);
      }
      const i = (y * width + x) * 4;
      // Screen the light over the picture.
      out.data[i] = 255 - (255 - (pixels.data[i] ?? 0)) * (1 - Math.min(1, r * k));
      out.data[i + 1] = 255 - (255 - (pixels.data[i + 1] ?? 0)) * (1 - Math.min(1, g * k));
      out.data[i + 2] = 255 - (255 - (pixels.data[i + 2] ?? 0)) * (1 - Math.min(1, b * k));
    }
  }
  return out;
}

/** Scattered pixel-sized specks of the foreground colour, for film texture. */
export function grain(pixels: Pixels, amount: number, size: number, seed = 1): Pixels {
  const next = random(seed);
  const cell = Math.max(1, Math.round(size));
  const { width, height } = pixels;
  const out = clonePixels(pixels);
  const k = amount / 100;
  for (let cy = 0; cy < height; cy += cell) {
    for (let cx = 0; cx < width; cx += cell) {
      const n = (next() - 0.5) * 2 * 80 * k;
      for (let y = cy; y < Math.min(height, cy + cell); y++) {
        for (let x = cx; x < Math.min(width, cx + cell); x++) {
          const i = (y * width + x) * 4;
          // Grain shows most in the midtones.
          const v = (pixels.data[i] ?? 0) + (pixels.data[i + 1] ?? 0) + (pixels.data[i + 2] ?? 0);
          const mid = 1 - Math.abs(v / 765 - 0.5) * 2;
          for (let c = 0; c < 3; c++) out.data[i + c] = (pixels.data[i + c] ?? 0) + n * (0.3 + mid);
        }
      }
    }
  }
  return out;
}
