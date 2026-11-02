/**
 * Text widths in CSS pixels, from a canvas when there is one. Without one
 * (tests) a width is estimated from the font size, which is enough for
 * deciding overflow and `#` fills.
 */

let context: OffscreenCanvasRenderingContext2D | null | undefined;
const cache = new Map<string, number>();
const CACHE_LIMIT = 5000;

function canvas(): OffscreenCanvasRenderingContext2D | null {
  if (context === undefined)
    context =
      typeof OffscreenCanvas === 'undefined' ? null : new OffscreenCanvas(1, 1).getContext('2d');
  return context;
}

/** The width of `text` in a CSS `font` shorthand, as `italic 700 15px "Calibri"`. */
export function measureText(text: string, font: string): number {
  if (!text) return 0;
  const key = `${font}\u0000${text}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const ctx = canvas();
  let width: number;
  if (ctx) {
    ctx.font = font;
    width = ctx.measureText(text).width;
  } else {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 15);
    width = text.length * size * 0.5;
  }
  if (cache.size >= CACHE_LIMIT) cache.clear();
  cache.set(key, width);
  return width;
}

/** Forgets measured widths, as when a bundled font finishes loading and widths change. */
export function clearMeasurements(): void {
  cache.clear();
}
