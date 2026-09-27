/**
 * Plain RGBA pixel buffers, laid out like ImageData (so an ImageData is
 * one): 8 bits a channel, straight (not premultiplied) alpha, rows from the
 * top. Everything in engine/ works on these without touching the DOM, so
 * it runs in tests and could run in a worker.
 */

export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export function createPixels(width: number, height: number): Pixels {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function clonePixels(pixels: Pixels): Pixels {
  return { width: pixels.width, height: pixels.height, data: pixels.data.slice() };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : Math.round(value);
}

/** Fills every pixel with one colour. */
export function fillPixels(pixels: Pixels, r: number, g: number, b: number, a = 255): Pixels {
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
  return pixels;
}

/** The part of `rect` inside a width × height area, or null if none is. */
export function intersectRect(rect: Rect, width: number, height: number): Rect | null {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(height, Math.ceil(rect.y + rect.height));
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** Normalises a rectangle dragged from `a` to `b` (in either direction). */
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  };
}

/** Copies a region out of `pixels` (areas outside it stay transparent). */
export function cropPixels(pixels: Pixels, rect: Rect): Pixels {
  const out = createPixels(rect.width, rect.height);
  const x0 = Math.max(0, rect.x);
  const x1 = Math.min(pixels.width, rect.x + rect.width);
  if (x1 <= x0) return out;
  for (let y = 0; y < rect.height; y++) {
    const sy = rect.y + y;
    if (sy < 0 || sy >= pixels.height) continue;
    const from = (sy * pixels.width + x0) * 4;
    out.data.set(
      pixels.data.subarray(from, from + (x1 - x0) * 4),
      (y * rect.width + x0 - rect.x) * 4,
    );
  }
  return out;
}

/**
 * Blends `changed` over `original` where a mask covers it: mask values
 * (0–255) say how much of the change to keep. The mask may be larger than
 * the pixels, which then sit at (offsetX, offsetY) in it, e.g. a document
 * selection over a layer that has been moved. Returns `changed`.
 */
export function keepMasked(
  original: Pixels,
  changed: Pixels,
  mask: { width: number; height: number; data: Uint8Array },
  offsetX = 0,
  offsetY = 0,
): Pixels {
  const { width, height } = original;
  const a = original.data;
  const b = changed.data;
  for (let y = 0; y < height; y++) {
    const my = y + offsetY;
    for (let x = 0; x < width; x++) {
      const mx = x + offsetX;
      const m =
        my < 0 || my >= mask.height || mx < 0 || mx >= mask.width
          ? 0
          : (mask.data[my * mask.width + mx] ?? 0);
      if (m === 255) continue;
      const i = (y * width + x) * 4;
      if (m === 0) {
        b[i] = a[i] ?? 0;
        b[i + 1] = a[i + 1] ?? 0;
        b[i + 2] = a[i + 2] ?? 0;
        b[i + 3] = a[i + 3] ?? 0;
        continue;
      }
      const t = m / 255;
      for (let c = 0; c < 4; c++) {
        const from = a[i + c] ?? 0;
        b[i + c] = from + ((b[i + c] ?? 0) - from) * t;
      }
    }
  }
  return changed;
}

/** Multiplies colour by alpha, into floats, so blurs don't darken edges. */
export function premultiply(pixels: Pixels): Float32Array {
  const { data } = pixels;
  const out = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = (data[i + 3] ?? 0) / 255;
    out[i] = (data[i] ?? 0) * a;
    out[i + 1] = (data[i + 1] ?? 0) * a;
    out[i + 2] = (data[i + 2] ?? 0) * a;
    out[i + 3] = data[i + 3] ?? 0;
  }
  return out;
}

/** Undoes premultiply(), writing into `pixels`. */
export function unpremultiply(values: Float32Array, pixels: Pixels): Pixels {
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const alpha = values[i + 3] ?? 0;
    if (alpha <= 0.001) {
      data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
      continue;
    }
    const scale = 255 / alpha;
    data[i] = (values[i] ?? 0) * scale;
    data[i + 1] = (values[i + 1] ?? 0) * scale;
    data[i + 2] = (values[i + 2] ?? 0) * scale;
    data[i + 3] = alpha;
  }
  return pixels;
}

/** A small, seedable random number generator (mulberry32), for repeatable noise. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
