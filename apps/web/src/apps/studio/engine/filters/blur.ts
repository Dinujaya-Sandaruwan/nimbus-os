/**
 * Blurs. Colours are blurred premultiplied by alpha, so transparent areas
 * don't bleed black into the edges of what's drawn.
 */
import { clonePixels, premultiply, unpremultiply, type Pixels } from '../pixels';

/**
 * One box-blur pass along rows (or columns) of interleaved values with
 * `channels` values per pixel. Edges repeat the outermost pixel.
 */
export function boxPass(
  src: Float32Array,
  dst: Float32Array,
  width: number,
  height: number,
  channels: number,
  radius: number,
  horizontal: boolean,
): void {
  const r = Math.max(0, Math.round(radius));
  const scale = 1 / (2 * r + 1);
  if (horizontal) {
    const last = width - 1;
    const lineStep = width * channels;
    for (let c = 0; c < channels; c++) {
      for (let y = 0; y < height; y++) {
        const base = y * lineStep + c;
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          sum += src[base + (k < 0 ? 0 : k > last ? last : k) * channels] ?? 0;
        }
        for (let x = 0; x < width; x++) {
          const add = x + r + 1 > last ? last : x + r + 1;
          const remove = x - r < 0 ? 0 : x - r;
          dst[base + x * channels] = sum * scale;
          sum += (src[base + add * channels] ?? 0) - (src[base + remove * channels] ?? 0);
        }
      }
    }
    return;
  }
  // Columns sweep down a whole row at a time: walking one column to the end
  // before starting the next misses the cache on every pixel of a big image.
  const last = height - 1;
  const row = width * channels;
  const acc = new Float64Array(row);
  for (let k = -r; k <= r; k++) {
    const offset = (k < 0 ? 0 : k > last ? last : k) * row;
    for (let i = 0; i < row; i++) acc[i] = (acc[i] ?? 0) + (src[offset + i] ?? 0);
  }
  for (let y = 0; y < height; y++) {
    const here = y * row;
    const add = (y + r + 1 > last ? last : y + r + 1) * row;
    const remove = (y - r < 0 ? 0 : y - r) * row;
    for (let i = 0; i < row; i++) {
      const sum = acc[i] ?? 0;
      dst[here + i] = sum * scale;
      acc[i] = sum + (src[add + i] ?? 0) - (src[remove + i] ?? 0);
    }
  }
}

/** Box sizes whose three passes approximate a Gaussian with this deviation. */
export function boxesForGauss(sigma: number, n = 3): number[] {
  const ideal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let lower = Math.floor(ideal);
  if (lower % 2 === 0) lower--;
  const upper = lower + 2;
  const m = Math.round(
    (12 * sigma * sigma - n * lower * lower - 4 * n * lower - 3 * n) / (-4 * lower - 4),
  );
  return Array.from({ length: n }, (_, i) => ((i < m ? lower : upper) - 1) / 2);
}

/** Gaussian-blurs interleaved values in place (three box passes each way). */
export function gaussianValues(
  values: Float32Array,
  width: number,
  height: number,
  channels: number,
  sigma: number,
): Float32Array {
  if (sigma <= 0) return values;
  const tmp = new Float32Array(values.length);
  for (const r of boxesForGauss(sigma)) {
    boxPass(values, tmp, width, height, channels, r, true);
    boxPass(tmp, values, width, height, channels, r, false);
  }
  return values;
}

export function gaussianBlur(pixels: Pixels, radius: number): Pixels {
  if (radius <= 0) return clonePixels(pixels);
  const values = premultiply(pixels);
  gaussianValues(values, pixels.width, pixels.height, 4, radius);
  return unpremultiply(values, clonePixels(pixels));
}

export function boxBlur(pixels: Pixels, radius: number): Pixels {
  if (radius <= 0) return clonePixels(pixels);
  const values = premultiply(pixels);
  const tmp = new Float32Array(values.length);
  boxPass(values, tmp, pixels.width, pixels.height, 4, radius, true);
  boxPass(tmp, values, pixels.width, pixels.height, 4, radius, false);
  return unpremultiply(values, clonePixels(pixels));
}

/** Reads a premultiplied pixel with bilinear filtering; edges repeat. */
export function sampleInto(
  values: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
  out: Float32Array,
): void {
  const fx = x < 0 ? 0 : x > width - 1 ? width - 1 : x;
  const fy = y < 0 ? 0 : y > height - 1 ? height - 1 : y;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = x0 + 1 < width ? x0 + 1 : x0;
  const y1 = y0 + 1 < height ? y0 + 1 : y0;
  const tx = fx - x0;
  const ty = fy - y0;
  const i00 = (y0 * width + x0) * 4;
  const i10 = (y0 * width + x1) * 4;
  const i01 = (y1 * width + x0) * 4;
  const i11 = (y1 * width + x1) * 4;
  for (let c = 0; c < 4; c++) {
    const top = (values[i00 + c] ?? 0) * (1 - tx) + (values[i10 + c] ?? 0) * tx;
    const bottom = (values[i01 + c] ?? 0) * (1 - tx) + (values[i11 + c] ?? 0) * tx;
    out[c] = top * (1 - ty) + bottom * ty;
  }
}

/** Averages `count` samples along a line through each pixel. */
export function motionBlur(pixels: Pixels, angle: number, distance: number): Pixels {
  const { width, height } = pixels;
  if (distance < 1) return clonePixels(pixels);
  const values = premultiply(pixels);
  const out = new Float32Array(values.length);
  const count = Math.min(96, Math.max(2, Math.round(distance)));
  const radians = (angle * Math.PI) / 180;
  const dx = Math.cos(radians) * distance;
  const dy = -Math.sin(radians) * distance;
  const sample = new Float32Array(4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < count; k++) {
        const t = k / (count - 1) - 0.5;
        sampleInto(values, width, height, x + dx * t, y + dy * t, sample);
        r += sample[0] ?? 0;
        g += sample[1] ?? 0;
        b += sample[2] ?? 0;
        a += sample[3] ?? 0;
      }
      const o = (y * width + x) * 4;
      out[o] = r / count;
      out[o + 1] = g / count;
      out[o + 2] = b / count;
      out[o + 3] = a / count;
    }
  }
  return unpremultiply(out, clonePixels(pixels));
}

/**
 * Spin rotates samples around the centre (by up to `amount` degrees); zoom
 * spreads them along the line to it, like a camera zooming mid-exposure.
 */
export function radialBlur(
  pixels: Pixels,
  mode: 'spin' | 'zoom',
  amount: number,
  centerX = 0.5,
  centerY = 0.5,
): Pixels {
  const { width, height } = pixels;
  if (amount <= 0) return clonePixels(pixels);
  const values = premultiply(pixels);
  const out = new Float32Array(values.length);
  const cx = centerX * width;
  const cy = centerY * height;
  const count = 32;
  const sample = new Float32Array(4);
  const spin = (amount * Math.PI) / 180;
  const zoom = amount / 100;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const px = x - cx;
      const py = y - cy;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let k = 0; k < count; k++) {
        const t = k / (count - 1) - 0.5;
        let sx: number;
        let sy: number;
        if (mode === 'spin') {
          const theta = spin * t;
          const cos = Math.cos(theta);
          const sin = Math.sin(theta);
          sx = cx + px * cos - py * sin;
          sy = cy + px * sin + py * cos;
        } else {
          const s = 1 - zoom * (t + 0.5) * 0.5;
          sx = cx + px * s;
          sy = cy + py * s;
        }
        sampleInto(values, width, height, sx, sy, sample);
        r += sample[0] ?? 0;
        g += sample[1] ?? 0;
        b += sample[2] ?? 0;
        a += sample[3] ?? 0;
      }
      const o = (y * width + x) * 4;
      out[o] = r / count;
      out[o + 1] = g / count;
      out[o + 2] = b / count;
      out[o + 3] = a / count;
    }
  }
  return unpremultiply(out, clonePixels(pixels));
}

/**
 * Blurs the top and bottom while a band across the middle stays sharp,
 * which makes a scene look like a miniature.
 */
export function tiltShift(
  pixels: Pixels,
  radius: number,
  center: number,
  band: number,
  falloff: number,
): Pixels {
  const blurred = gaussianBlur(pixels, radius);
  const { width, height } = pixels;
  const out = clonePixels(pixels);
  const mid = center * height;
  const half = (band * height) / 2;
  const fade = Math.max(1, falloff * height);
  for (let y = 0; y < height; y++) {
    const distance = Math.max(0, Math.abs(y - mid) - half);
    const t = Math.min(1, distance / fade);
    if (t === 0) continue;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      for (let c = 0; c < 4; c++) {
        const a = pixels.data[i + c] ?? 0;
        out.data[i + c] = a + ((blurred.data[i + c] ?? 0) - a) * t;
      }
    }
  }
  return out;
}
