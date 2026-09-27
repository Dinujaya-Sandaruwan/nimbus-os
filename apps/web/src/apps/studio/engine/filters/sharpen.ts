/** Sharpening, and filters built on the difference from a blur. */
import { luminance } from '../color';
import { clonePixels, type Pixels } from '../pixels';
import { gaussianBlur } from './blur';

/**
 * Adds back `amount` (a fraction) of the detail a blur of `radius` removes,
 * where it differs by at least `threshold` levels, the classic unsharp mask.
 */
export function unsharpMask(
  pixels: Pixels,
  amount: number,
  radius: number,
  threshold: number,
): Pixels {
  const blurred = gaussianBlur(pixels, radius);
  const out = clonePixels(pixels);
  const src = pixels.data;
  const soft = blurred.data;
  const dst = out.data;
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i] ?? 0;
    const g = src[i + 1] ?? 0;
    const b = src[i + 2] ?? 0;
    const br = soft[i] ?? 0;
    const bg = soft[i + 1] ?? 0;
    const bb = soft[i + 2] ?? 0;
    if (threshold > 0 && Math.abs(luminance(r, g, b) - luminance(br, bg, bb)) < threshold) {
      continue;
    }
    dst[i] = r + (r - br) * amount;
    dst[i + 1] = g + (g - bg) * amount;
    dst[i + 2] = b + (b - bb) * amount;
  }
  return out;
}

export function sharpen(pixels: Pixels, strong = false): Pixels {
  return unsharpMask(pixels, strong ? 1.6 : 0.8, strong ? 1.2 : 0.8, 0);
}

/** Keeps only detail finer than `radius`, around middle grey. */
export function highPass(pixels: Pixels, radius: number): Pixels {
  const blurred = gaussianBlur(pixels, radius);
  const out = clonePixels(pixels);
  for (let i = 0; i < out.data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      out.data[i + c] = 128 + (pixels.data[i + c] ?? 0) - (blurred.data[i + c] ?? 0);
    }
  }
  return out;
}

/**
 * Brightens shadows and darkens highlights by how dark or light their
 * surroundings (a blur of `radius`) are, keeping local contrast.
 */
export function shadowsHighlights(
  pixels: Pixels,
  shadows: number,
  highlights: number,
  radius = 30,
): Pixels {
  const blurred = gaussianBlur(pixels, radius);
  const out = clonePixels(pixels);
  const s = shadows / 100;
  const h = highlights / 100;
  for (let i = 0; i < out.data.length; i += 4) {
    const around =
      luminance(blurred.data[i] ?? 0, blurred.data[i + 1] ?? 0, blurred.data[i + 2] ?? 0) / 255;
    const dark = (1 - around) * (1 - around);
    const light = around * around;
    for (let c = 0; c < 3; c++) {
      const v = (pixels.data[i + c] ?? 0) / 255;
      const lifted = v + s * dark * (1 - v) * 1.2;
      const lowered = lifted - h * light * lifted * 0.9;
      out.data[i + c] = lowered * 255;
    }
  }
  return out;
}

/** Local contrast: an unsharp mask with a wide radius. */
export function clarity(pixels: Pixels, amount: number): Pixels {
  return unsharpMask(
    pixels,
    amount / 100,
    Math.max(8, Math.min(pixels.width, pixels.height) / 40),
    0,
  );
}
