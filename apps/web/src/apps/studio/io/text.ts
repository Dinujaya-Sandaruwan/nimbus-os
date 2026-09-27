/**
 * Draws type layers. Laying out lines is plain arithmetic over a measuring
 * function; drawing them needs a canvas.
 */
import type { TextSpec } from '../engine/document';
import { createPixels, type Pixels } from '../engine/pixels';

export interface TextLine {
  text: string;
  /** Left edge relative to the anchor. */
  x: number;
  /** Top relative to the anchor. */
  y: number;
  width: number;
}

export interface TextLayout {
  lines: TextLine[];
  /** Pixel size of the type. */
  px: number;
  /** The box the lines fill, relative to the anchor. */
  left: number;
  width: number;
  height: number;
}

/** Type size in pixels: points at the document's resolution. */
export const pointsToPixels = (points: number, resolution: number): number =>
  (points * resolution) / 72;

/** Breaks text into lines, wrapping words to the box when there is one. */
export function layoutText(
  spec: TextSpec,
  px: number,
  measure: (text: string) => number,
): TextLayout {
  const lineHeight = px * spec.lineHeight;
  const rows: { text: string; width: number }[] = [];
  for (const paragraph of spec.text.split('\n')) {
    if (spec.boxWidth === null) {
      rows.push({ text: paragraph, width: measure(paragraph) });
      continue;
    }
    let line = '';
    for (const word of paragraph.split(/(\s+)/)) {
      const next = line + word;
      if (line.trim() && measure(next.trimEnd()) > spec.boxWidth) {
        rows.push({ text: line.trimEnd(), width: measure(line.trimEnd()) });
        line = word.trimStart();
      } else {
        line = next;
      }
    }
    rows.push({ text: line.trimEnd(), width: measure(line.trimEnd()) });
  }
  const widest = Math.max(0, ...rows.map((row) => row.width));
  const boxWidth = spec.boxWidth ?? widest;
  // Point text hangs from its anchor by alignment; box text starts at it.
  const left =
    spec.boxWidth !== null
      ? 0
      : spec.align === 'center'
        ? -boxWidth / 2
        : spec.align === 'right'
          ? -boxWidth
          : 0;
  const lines = rows.map((row, index) => {
    const slack = boxWidth - row.width;
    const offset = spec.align === 'center' ? slack / 2 : spec.align === 'right' ? slack : 0;
    return { text: row.text, x: left + offset, y: index * lineHeight, width: row.width };
  });
  return { lines, px, left, width: boxWidth, height: rows.length * lineHeight };
}

export function cssFont(spec: TextSpec, px: number): string {
  return `${spec.italic ? 'italic ' : ''}${spec.weight} ${px}px ${spec.font}`;
}

let scratch: CanvasRenderingContext2D | null = null;

function context(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available.');
  return ctx;
}

function prepare(ctx: CanvasRenderingContext2D, spec: TextSpec, px: number): void {
  ctx.font = cssFont(spec, px);
  ctx.letterSpacing = `${(spec.tracking / 1000) * px}px`;
  ctx.textBaseline = 'alphabetic';
}

/** Measures with the layer's font. */
export function textMeasurer(spec: TextSpec, px: number): (text: string) => number {
  scratch ??= context(1, 1);
  const ctx = scratch;
  prepare(ctx, spec, px);
  return (text) => ctx.measureText(text).width;
}

/** Renders a type layer's pixels and where they go in the document. */
export function renderText(
  spec: TextSpec,
  resolution: number,
): { pixels: Pixels; x: number; y: number } {
  const px = pointsToPixels(spec.size, resolution);
  const layout = layoutText(spec, px, textMeasurer(spec, px));
  // Room for descenders, italics and swashes past the measured box.
  const pad = Math.ceil(px * 0.5);
  const x0 = Math.floor(spec.x + layout.left) - pad;
  const y0 = Math.floor(spec.y) - pad;
  const width = Math.ceil(layout.width) + pad * 2;
  const height = Math.ceil(layout.height) + pad * 2;
  const ctx = context(width, height);
  prepare(ctx, spec, px);
  const { r, g, b } = spec.color;
  ctx.fillStyle = `rgb(${r} ${g} ${b})`;
  ctx.strokeStyle = ctx.fillStyle;
  const lineHeight = px * spec.lineHeight;
  // Sit the text in its line the way CSS does: ascent centred in the leading.
  const baseline = (lineHeight - px) / 2 + px * 0.8;
  for (const line of layout.lines) {
    const x = spec.x + line.x - x0;
    const y = spec.y + line.y - y0 + baseline;
    ctx.fillText(line.text, x, y);
    if (spec.underline && line.text) {
      ctx.lineWidth = Math.max(1, px / 14);
      ctx.beginPath();
      ctx.moveTo(x, y + px * 0.1);
      ctx.lineTo(x + line.width, y + px * 0.1);
      ctx.stroke();
    }
  }
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = createPixels(width, height);
  pixels.data.set(image.data);
  if (!spec.antialias) {
    for (let i = 3; i < pixels.data.length; i += 4)
      pixels.data[i] = (pixels.data[i] ?? 0) >= 128 ? 255 : 0;
  }
  // Canvas gives un-premultiplied edges tinted by nothing; set the colour outright.
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (pixels.data[i + 3]) pixels.data.set([r, g, b], i);
  }
  return { pixels, x: x0, y: y0 };
}
