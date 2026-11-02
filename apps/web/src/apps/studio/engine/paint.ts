/**
 * Turns stroke coverage into pixels. Every painting tool is a "painter":
 * what the stroke would reveal at full strength (a colour, another part of
 * the image, a filtered copy…). Each update rebuilds the stroked area from
 * the pixels as they were before the stroke, so opacity caps the stroke
 * instead of stacking up.
 */
import { blendInto, type BlendMode } from './blend';
import type { StrokeMask } from './brush';
import { hslToRgbInto, rgbToHslInto, type RGB } from './color';
import { createMask } from './mask';
import { createPixels, cropPixels, fillPixels, type Pixels, type Rect } from './pixels';

export type Painter =
  /** Paint a colour with a blend mode (brush, pencil). */
  | { kind: 'color'; color: RGB; mode: BlendMode }
  /** Take pixels away (eraser). */
  | { kind: 'erase' }
  /** Reveal other pixels, positioned in buffer coordinates (clone stamp, history brush). */
  | { kind: 'source'; pixels: Pixels; x: number; y: number; mode: BlendMode }
  /**
   * Reveal a same-size copy made from the original (blur, sharpen, dodge,
   * burn, sponge). `prepare` makes the part of it a stroke is about to show.
   */
  | { kind: 'filtered'; pixels: Pixels; prepare?: (rect: Rect) => void };

export interface PaintOptions {
  /** 0–1: the most a stroke can cover. */
  opacity: number;
  /** Keep existing transparency (lock transparency). */
  preserveAlpha: boolean;
}

/**
 * Rebuilds `rect` of `result` from `original` with the stroke applied.
 * All three buffers have the stroke's size.
 */
export function applyStroke(
  original: Pixels,
  result: Pixels,
  stroke: StrokeMask,
  rect: Rect,
  painter: Painter,
  options: PaintOptions,
): void {
  const { width } = original;
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    const from = (y * width + rect.x) * 4;
    result.data.set(original.data.subarray(from, from + rect.width * 4), from);
  }
  if (painter.kind === 'erase') {
    for (let y = rect.y; y < rect.y + rect.height; y++) {
      for (let x = rect.x; x < rect.x + rect.width; x++) {
        const k = (stroke.data[y * width + x] ?? 0) * options.opacity;
        if (k <= 0) continue;
        const i = (y * width + x) * 4 + 3;
        result.data[i] = (original.data[i] ?? 0) * (1 - k);
      }
    }
    return;
  }
  // Coverage as a mask over just the rect.
  const coverage = createMask(rect.width, rect.height);
  for (let y = 0; y < rect.height; y++) {
    for (let x = 0; x < rect.width; x++) {
      const k = stroke.data[(y + rect.y) * width + x + rect.x] ?? 0;
      coverage.data[y * rect.width + x] = Math.round(k * 255);
    }
  }
  const mask = { mask: coverage, x: rect.x, y: rect.y, outside: 0 };
  switch (painter.kind) {
    case 'color': {
      const { r, g, b } = painter.color;
      const source = fillPixels(createPixels(rect.width, rect.height), r, g, b);
      blendInto(result, source, {
        mode: painter.mode,
        opacity: options.opacity,
        x: rect.x,
        y: rect.y,
        mask,
        preserveAlpha: options.preserveAlpha,
      });
      return;
    }
    case 'source':
      blendInto(result, painter.pixels, {
        mode: painter.mode,
        opacity: options.opacity,
        x: painter.x,
        y: painter.y,
        rect,
        mask,
        preserveAlpha: options.preserveAlpha,
      });
      return;
    case 'filtered': {
      painter.prepare?.(rect);
      // A filtered copy replaces pixels outright, alpha included.
      const f = painter.pixels.data;
      for (let y = rect.y; y < rect.y + rect.height; y++) {
        for (let x = rect.x; x < rect.x + rect.width; x++) {
          const k =
            ((coverage.data[(y - rect.y) * rect.width + x - rect.x] ?? 0) / 255) * options.opacity;
          if (k <= 0) continue;
          const i = (y * width + x) * 4;
          const alpha = options.preserveAlpha ? 3 : 4;
          for (let c = 0; c < alpha; c++) {
            const v = original.data[i + c] ?? 0;
            result.data[i + c] = v + ((f[i + c] ?? 0) - v) * k;
          }
        }
      }
      return;
    }
  }
}

const TILE = 256;

/**
 * A filtered copy made a tile at a time as a stroke reaches it, so a
 * retouching stroke on a big photo doesn't filter the whole of it first.
 * `margin` is how far the filter looks around each pixel.
 */
export function lazyFilter(
  original: Pixels,
  margin: number,
  filter: (part: Pixels) => Pixels,
): { pixels: Pixels; prepare: (rect: Rect) => void } {
  const { width, height } = original;
  const pixels = createPixels(width, height);
  const across = Math.ceil(width / TILE);
  const done = new Uint8Array(across * Math.ceil(height / TILE));
  const prepare = (rect: Rect): void => {
    const lastY = Math.min(height - 1, rect.y + rect.height - 1);
    const lastX = Math.min(width - 1, rect.x + rect.width - 1);
    for (let ty = Math.floor(rect.y / TILE); ty <= Math.floor(lastY / TILE); ty++) {
      for (let tx = Math.floor(rect.x / TILE); tx <= Math.floor(lastX / TILE); tx++) {
        const id = ty * across + tx;
        if (done[id]) continue;
        done[id] = 1;
        const x0 = tx * TILE;
        const y0 = ty * TILE;
        const tw = Math.min(TILE, width - x0);
        const th = Math.min(TILE, height - y0);
        const area = {
          x: Math.max(0, x0 - margin),
          y: Math.max(0, y0 - margin),
          width: 0,
          height: 0,
        };
        area.width = Math.min(width, x0 + tw + margin) - area.x;
        area.height = Math.min(height, y0 + th + margin) - area.y;
        const part = filter(cropPixels(original, area));
        for (let y = 0; y < th; y++) {
          const from = ((y + y0 - area.y) * part.width + x0 - area.x) * 4;
          pixels.data.set(part.data.subarray(from, from + tw * 4), ((y + y0) * width + x0) * 4);
        }
      }
    }
  };
  return { pixels, prepare };
}

export type ToneRange = 'shadows' | 'midtones' | 'highlights';

/** How much a level belongs to a tonal range, for dodge and burn. */
function rangeWeight(level: number, range: ToneRange): number {
  const l = level / 255;
  if (range === 'shadows') return Math.max(0, 1 - l * 2) ** 0.8;
  if (range === 'highlights') return Math.max(0, l * 2 - 1) ** 0.8;
  return 1 - Math.abs(l - 0.5) * 2;
}

/** Lightens (dodge) or darkens (burn) a copy, weighted to one tonal range. */
export function toneCopy(
  pixels: Pixels,
  lighten: boolean,
  range: ToneRange,
  exposure: number,
): Pixels {
  const out = createPixels(pixels.width, pixels.height);
  out.data.set(pixels.data);
  const { data } = out;
  for (let i = 0; i < data.length; i += 4) {
    const level = Math.max(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0);
    const w = rangeWeight(level, range) * exposure;
    if (w <= 0) continue;
    for (let c = 0; c < 3; c++) {
      const v = data[i + c] ?? 0;
      data[i + c] = lighten ? v + (255 - v) * w * 0.5 : v * (1 - w * 0.5);
    }
  }
  return out;
}

/** Adds (saturate) or takes away (desaturate) colour from a copy. */
export function spongeCopy(pixels: Pixels, saturate: boolean, flow: number): Pixels {
  const out = createPixels(pixels.width, pixels.height);
  out.data.set(pixels.data);
  const { data } = out;
  const hsl = { h: 0, s: 0, l: 0 };
  const rgb = { r: 0, g: 0, b: 0 };
  for (let i = 0; i < data.length; i += 4) {
    rgbToHslInto(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0, hsl);
    const s = saturate ? hsl.s + (1 - hsl.s) * flow * 0.6 : hsl.s * (1 - flow * 0.8);
    hslToRgbInto(hsl.h, s, hsl.l, rgb);
    data[i] = rgb.r;
    data[i + 1] = rgb.g;
    data[i + 2] = rgb.b;
  }
  return out;
}

/**
 * One smudge dab: drags the colour under the previous dab toward the
 * current one. Works incrementally on `pixels`, in place.
 */
export function smudgeDab(
  pixels: Pixels,
  from: { x: number; y: number },
  to: { x: number; y: number },
  radius: number,
  hardness: number,
  strength: number,
): void {
  const { width, height, data } = pixels;
  const r = Math.max(1, radius);
  const reach = Math.ceil(r);
  const dx = Math.round(to.x - from.x);
  const dy = Math.round(to.y - from.y);
  const cx = Math.round(to.x);
  const cy = Math.round(to.y);
  // Sample first so the dab doesn't smear into itself.
  const size = reach * 2 + 1;
  const sample = new Float32Array(size * size * 4);
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const sx = Math.min(width - 1, Math.max(0, cx + x - dx));
      const sy = Math.min(height - 1, Math.max(0, cy + y - dy));
      const s = ((y + reach) * size + x + reach) * 4;
      const i = (sy * width + sx) * 4;
      const a = (data[i + 3] ?? 0) / 255;
      sample[s] = (data[i] ?? 0) * a;
      sample[s + 1] = (data[i + 1] ?? 0) * a;
      sample[s + 2] = (data[i + 2] ?? 0) * a;
      sample[s + 3] = a;
    }
  }
  for (let y = -reach; y <= reach; y++) {
    const py = cy + y;
    if (py < 0 || py >= height) continue;
    for (let x = -reach; x <= reach; x++) {
      const px = cx + x;
      if (px < 0 || px >= width) continue;
      const d = Math.hypot(x, y) / r;
      if (d > 1) continue;
      const falloff = d <= hardness ? 1 : 1 - (d - hardness) / Math.max(0.001, 1 - hardness);
      const k = strength * falloff;
      const s = ((y + reach) * size + x + reach) * 4;
      const i = (py * width + px) * 4;
      const a = (data[i + 3] ?? 0) / 255;
      const alpha = a + ((sample[s + 3] ?? 0) - a) * k;
      if (alpha <= 0) {
        data[i + 3] = 0;
        continue;
      }
      for (let c = 0; c < 3; c++) {
        const mixed = (data[i + c] ?? 0) * a + ((sample[s + c] ?? 0) - (data[i + c] ?? 0) * a) * k;
        data[i + c] = mixed / alpha;
      }
      data[i + 3] = alpha * 255;
    }
  }
}
