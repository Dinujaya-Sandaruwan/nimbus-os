/** Stylize and pixelate filters. */
import { luminance } from '../color';
import { clonePixels, type Pixels } from '../pixels';

function lightness(pixels: Pixels): Float32Array {
  const { data } = pixels;
  const out = new Float32Array(pixels.width * pixels.height);
  for (let i = 0; i < out.length; i++) {
    out[i] = luminance(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0);
  }
  return out;
}

function at(values: Float32Array, width: number, height: number, x: number, y: number): number {
  const cx = x < 0 ? 0 : x >= width ? width - 1 : x;
  const cy = y < 0 ? 0 : y >= height ? height - 1 : y;
  return values[cy * width + cx] ?? 0;
}

/** Sobel gradients of brightness. */
function sobel(
  values: Float32Array,
  width: number,
  height: number,
  x: number,
  y: number,
): [number, number] {
  const tl = at(values, width, height, x - 1, y - 1);
  const t = at(values, width, height, x, y - 1);
  const tr = at(values, width, height, x + 1, y - 1);
  const l = at(values, width, height, x - 1, y);
  const r = at(values, width, height, x + 1, y);
  const bl = at(values, width, height, x - 1, y + 1);
  const b = at(values, width, height, x, y + 1);
  const br = at(values, width, height, x + 1, y + 1);
  return [tr + 2 * r + br - tl - 2 * l - bl, bl + 2 * b + br - tl - 2 * t - tr];
}

/**
 * Raises the picture into relief lit from `angle` degrees. `amount` is the
 * strength in percent; `height` the distance between the samples.
 */
export function emboss(pixels: Pixels, angle: number, height: number, amount: number): Pixels {
  const { width } = pixels;
  const values = lightness(pixels);
  const out = clonePixels(pixels);
  const radians = (angle * Math.PI) / 180;
  const dx = Math.cos(radians) * height;
  const dy = -Math.sin(radians) * height;
  const k = amount / 100;
  for (let y = 0; y < pixels.height; y++) {
    for (let x = 0; x < width; x++) {
      const ahead = at(values, width, pixels.height, Math.round(x + dx), Math.round(y + dy));
      const behind = at(values, width, pixels.height, Math.round(x - dx), Math.round(y - dy));
      const v = 128 + (ahead - behind) * k;
      const i = (y * width + x) * 4;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = v;
    }
  }
  return out;
}

/** Dark lines on white where brightness changes sharply. */
export function findEdges(pixels: Pixels): Pixels {
  const { width, height } = pixels;
  const values = lightness(pixels);
  const out = clonePixels(pixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [gx, gy] = sobel(values, width, height, x, y);
      const edge = Math.min(255, Math.hypot(gx, gy) / 2);
      // Keep a hint of each channel's own edge colour.
      for (let c = 0; c < 3; c++) {
        const v = pixels.data[i + c] ?? 0;
        out.data[i + c] = 255 - edge * (0.75 + (0.25 * (255 - v)) / 255);
      }
    }
  }
  return out;
}

/** Bright edges on black, with the edge direction as the hue. */
export function glowingEdges(pixels: Pixels, brightness = 100): Pixels {
  const { width, height } = pixels;
  const values = lightness(pixels);
  const out = clonePixels(pixels);
  const k = brightness / 100;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [gx, gy] = sobel(values, width, height, x, y);
      const edge = Math.min(1, (Math.hypot(gx, gy) / 400) * k);
      for (let c = 0; c < 3; c++) out.data[i + c] = (pixels.data[i + c] ?? 0) * edge * 1.5;
    }
  }
  return out;
}

/** Inverts levels above the middle, like an overexposed print. */
export function solarize(pixels: Pixels): Pixels {
  const out = clonePixels(pixels);
  for (let i = 0; i < out.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = out.data[i + c] ?? 0;
      out.data[i + c] = v > 127 ? 255 - v : v;
    }
  }
  return out;
}

/**
 * Oil paint: each pixel takes the average colour of the most common
 * brightness around it, which clumps colours into brush-like patches.
 */
export function oilPaint(pixels: Pixels, radius: number, levels = 20): Pixels {
  const r = Math.max(1, Math.round(radius));
  const { width, height, data } = pixels;
  const out = clonePixels(pixels);
  const bins = Math.max(2, Math.round(levels));
  const bin = new Uint8Array(width * height);
  for (let i = 0; i < bin.length; i++) {
    const l = luminance(data[i * 4] ?? 0, data[i * 4 + 1] ?? 0, data[i * 4 + 2] ?? 0);
    bin[i] = Math.min(bins - 1, Math.floor((l / 256) * bins));
  }
  const count = new Uint32Array(bins);
  const sumR = new Float64Array(bins);
  const sumG = new Float64Array(bins);
  const sumB = new Float64Array(bins);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      count.fill(0);
      sumR.fill(0);
      sumG.fill(0);
      sumB.fill(0);
      for (let yy = Math.max(0, y - r); yy <= Math.min(height - 1, y + r); yy++) {
        for (let xx = Math.max(0, x - r); xx <= Math.min(width - 1, x + r); xx++) {
          const j = yy * width + xx;
          const k = bin[j] ?? 0;
          count[k] = (count[k] ?? 0) + 1;
          sumR[k] = (sumR[k] ?? 0) + (data[j * 4] ?? 0);
          sumG[k] = (sumG[k] ?? 0) + (data[j * 4 + 1] ?? 0);
          sumB[k] = (sumB[k] ?? 0) + (data[j * 4 + 2] ?? 0);
        }
      }
      let best = 0;
      for (let k = 1; k < bins; k++) if ((count[k] ?? 0) > (count[best] ?? 0)) best = k;
      const n = count[best] ?? 1;
      const o = (y * width + x) * 4;
      out.data[o] = (sumR[best] ?? 0) / n;
      out.data[o + 1] = (sumG[best] ?? 0) / n;
      out.data[o + 2] = (sumB[best] ?? 0) / n;
    }
  }
  return out;
}

/** Squares of `size` pixels, each the average colour of what it covers. */
export function mosaic(pixels: Pixels, size: number): Pixels {
  const cell = Math.max(1, Math.round(size));
  const { width, height, data } = pixels;
  const out = clonePixels(pixels);
  for (let cy = 0; cy < height; cy += cell) {
    for (let cx = 0; cx < width; cx += cell) {
      const x1 = Math.min(width, cx + cell);
      const y1 = Math.min(height, cy + cell);
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let y = cy; y < y1; y++) {
        for (let x = cx; x < x1; x++) {
          const i = (y * width + x) * 4;
          const alpha = data[i + 3] ?? 0;
          r += (data[i] ?? 0) * alpha;
          g += (data[i + 1] ?? 0) * alpha;
          b += (data[i + 2] ?? 0) * alpha;
          a += alpha;
        }
      }
      const n = (x1 - cx) * (y1 - cy);
      for (let y = cy; y < y1; y++) {
        for (let x = cx; x < x1; x++) {
          const i = (y * width + x) * 4;
          if (a > 0) {
            out.data[i] = r / a;
            out.data[i + 1] = g / a;
            out.data[i + 2] = b / a;
          }
          out.data[i + 3] = a / n;
        }
      }
    }
  }
  return out;
}

/**
 * Halftone: a grid of dots, rotated by `angle`, each as large as the
 * surrounding area is dark.
 */
export function colorHalftone(pixels: Pixels, size: number, angle = 45): Pixels {
  const cell = Math.max(2, size);
  const { width, height, data } = pixels;
  const out = clonePixels(pixels);
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const values = lightness(pixels);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Position in the rotated grid, and the centre of its cell.
      const u = x * cos + y * sin;
      const v = -x * sin + y * cos;
      const cu = (Math.floor(u / cell) + 0.5) * cell;
      const cv = (Math.floor(v / cell) + 0.5) * cell;
      const sx = Math.round(cu * cos - cv * sin);
      const sy = Math.round(cu * sin + cv * cos);
      const dark = 1 - at(values, width, height, sx, sy) / 255;
      const radius = Math.sqrt(dark) * cell * 0.71;
      const distance = Math.hypot(u - cu, v - cv);
      // Antialias the dot's edge over one pixel.
      const ink = Math.min(1, Math.max(0, radius - distance + 0.5));
      const i = (y * width + x) * 4;
      const source =
        (Math.min(height - 1, Math.max(0, sy)) * width + Math.min(width - 1, Math.max(0, sx))) * 4;
      for (let c = 0; c < 3; c++) {
        // Dots take the (darkened) colour of their cell on white paper.
        const colour = (data[source + c] ?? 0) * 0.6;
        out.data[i + c] = 255 - (255 - colour) * ink;
      }
    }
  }
  return out;
}

/** Streaks each pixel sideways by random amounts, like wind blowing paint. */
export function wind(pixels: Pixels, strength: number, fromLeft = true): Pixels {
  const { width, height, data } = pixels;
  const out = clonePixels(pixels);
  const reach = Math.max(1, Math.round(strength));
  const values = lightness(pixels);
  for (let y = 0; y < height; y++) {
    for (let step = 0; step < width; step++) {
      const x = fromLeft ? step : width - 1 - step;
      const i = y * width + x;
      const l = values[i] ?? 0;
      // Bright pixels blow further along the row.
      const length = Math.round((l / 255) * reach);
      for (let k = 1; k <= length; k++) {
        const xx = fromLeft ? x + k : x - k;
        if (xx < 0 || xx >= width) break;
        const j = y * width + xx;
        if ((values[j] ?? 0) >= l) break;
        const fade = 1 - k / (length + 1);
        for (let c = 0; c < 3; c++) {
          const cur = out.data[j * 4 + c] ?? 0;
          out.data[j * 4 + c] = cur + ((data[i * 4 + c] ?? 0) - cur) * fade * 0.5;
        }
      }
    }
  }
  return out;
}
