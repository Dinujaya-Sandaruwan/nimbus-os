/** Adding and removing noise. */
import { luminance } from '../color';
import { clonePixels, random, type Pixels } from '../pixels';

/**
 * Adds noise of up to `amount` levels. Gaussian noise clusters near zero
 * like film grain; monochromatic noise changes all channels together.
 */
export function addNoise(
  pixels: Pixels,
  amount: number,
  gaussian: boolean,
  monochromatic: boolean,
  seed = 1,
): Pixels {
  const next = random(seed);
  const sample = gaussian
    ? () => {
        // Box–Muller, scaled so most values fall within ±amount.
        const u = Math.max(1e-9, next());
        const v = next();
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * (amount / 2.5);
      }
    : () => (next() * 2 - 1) * amount;
  const out = clonePixels(pixels);
  const { data } = out;
  for (let i = 0; i < data.length; i += 4) {
    if (monochromatic) {
      const n = sample();
      data[i] = (data[i] ?? 0) + n;
      data[i + 1] = (data[i + 1] ?? 0) + n;
      data[i + 2] = (data[i + 2] ?? 0) + n;
    } else {
      data[i] = (data[i] ?? 0) + sample();
      data[i + 1] = (data[i + 1] ?? 0) + sample();
      data[i + 2] = (data[i + 2] ?? 0) + sample();
    }
  }
  return out;
}

/**
 * Replaces each pixel with the one of median brightness around it, which
 * removes specks and scratches while keeping edges.
 */
export function median(pixels: Pixels, radius: number): Pixels {
  const r = Math.max(1, Math.round(radius));
  const { width, height, data } = pixels;
  const out = clonePixels(pixels);
  // Brightness of every pixel, and a running histogram of the window.
  const light = new Uint8Array(width * height);
  for (let i = 0; i < light.length; i++) {
    light[i] = Math.round(luminance(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0));
  }
  const counts = new Uint32Array(256);
  for (let y = 0; y < height; y++) {
    counts.fill(0);
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(height - 1, y + r);
    let total = 0;
    const addColumn = (x: number, delta: number): void => {
      if (x < 0 || x >= width) return;
      for (let yy = y0; yy <= y1; yy++) {
        const l = light[yy * width + x] ?? 0;
        counts[l] = (counts[l] ?? 0) + delta;
      }
      total += delta * (y1 - y0 + 1);
    };
    for (let x = -r; x < r; x++) addColumn(x, 1);
    for (let x = 0; x < width; x++) {
      addColumn(x + r, 1);
      addColumn(x - r - 1, -1);
      let seen = 0;
      let level = 0;
      while (level < 255 && seen + (counts[level] ?? 0) <= total / 2) seen += counts[level++] ?? 0;
      // Take the colour of the nearest pixel with that brightness.
      let best = y * width + x;
      let bestDistance = Infinity;
      for (let yy = y0; yy <= y1 && bestDistance > 0; yy++) {
        for (let xx = Math.max(0, x - r); xx <= Math.min(width - 1, x + r); xx++) {
          const j = yy * width + xx;
          if (light[j] !== level) continue;
          const d = Math.abs(xx - x) + Math.abs(yy - y);
          if (d < bestDistance) {
            bestDistance = d;
            best = j;
          }
        }
      }
      const o = (y * width + x) * 4;
      out.data[o] = data[best * 4] ?? 0;
      out.data[o + 1] = data[best * 4 + 1] ?? 0;
      out.data[o + 2] = data[best * 4 + 2] ?? 0;
    }
  }
  return out;
}

/**
 * Smooths flat areas but leaves edges: each neighbour counts less the more
 * its colour differs (a bilateral filter).
 */
export function reduceNoise(pixels: Pixels, strength: number, radius = 2): Pixels {
  const r = Math.max(1, Math.round(radius));
  const { width, height, data } = pixels;
  const out = clonePixels(pixels);
  const range = Math.max(1, strength) * 2;
  const rangeScale = -1 / (2 * range * range);
  const spaceScale = -1 / (2 * r * r);
  const weights = new Float32Array(766);
  for (let d = 0; d < weights.length; d++) weights[d] = Math.exp(d * d * rangeScale);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r0 = data[i] ?? 0;
      const g0 = data[i + 1] ?? 0;
      const b0 = data[i + 2] ?? 0;
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          const j = (yy * width + xx) * 4;
          const r1 = data[j] ?? 0;
          const g1 = data[j + 1] ?? 0;
          const b1 = data[j + 2] ?? 0;
          const diff = Math.abs(r1 - r0) + Math.abs(g1 - g0) + Math.abs(b1 - b0);
          const w = (weights[diff] ?? 0) * Math.exp((dx * dx + dy * dy) * spaceScale);
          sr += r1 * w;
          sg += g1 * w;
          sb += b1 * w;
          sw += w;
        }
      }
      out.data[i] = sr / sw;
      out.data[i + 1] = sg / sw;
      out.data[i + 2] = sb / sw;
    }
  }
  return out;
}
