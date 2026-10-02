/**
 * Drawing a graphic's layers on a 2D canvas, as the Essential Graphics
 * panel styles them: text with fill, stroke, background and shadow, and
 * rectangles, ellipses and Pen-drawn paths. Each layer is placed by its own Position,
 * Rotation, Scale and Opacity, in the graphic's pixels.
 */
import type { Values } from '../effects/types';
import { bool, num, str, vec } from '../effects/types';
import { layoutText, letterSpacing, type TextAlign, type TextBlock } from './layout';

/** The type faces offered for text, as CSS font stacks. */
export const FONTS: readonly { value: string; label: string }[] = [
  { value: '"Inter Variable", Inter, system-ui, sans-serif', label: 'Inter' },
  { value: 'system-ui, sans-serif', label: 'System UI' },
  { value: 'Helvetica, Arial, sans-serif', label: 'Helvetica' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
  { value: '"Trebuchet MS", sans-serif', label: 'Trebuchet MS' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: '"Times New Roman", Times, serif', label: 'Times New Roman' },
  { value: 'Palatino, "Palatino Linotype", serif', label: 'Palatino' },
  { value: '"Courier New", Courier, monospace', label: 'Courier New' },
  { value: 'ui-monospace, Menlo, monospace', label: 'Monospace' },
  { value: 'Impact, Haettenschweiler, sans-serif', label: 'Impact' },
  { value: '"Comic Sans MS", cursive', label: 'Comic Sans MS' },
];

export const WEIGHTS: readonly { value: string; label: string }[] = [
  { value: '300', label: 'Light' },
  { value: '400', label: 'Regular' },
  { value: '500', label: 'Medium' },
  { value: '600', label: 'Semibold' },
  { value: '700', label: 'Bold' },
  { value: '900', label: 'Black' },
];

/** How a layer moves over its clip, as Premiere's rolling and crawling titles do. */
export type Travel = 'none' | 'roll' | 'crawl';

/** A colour param as CSS, at `alpha`. */
export function cssColor(values: Values, key: string, fallback: readonly number[], alpha = 1) {
  const [r = 0, g = 0, b = 0] = vec(values, key, fallback).map((c) =>
    Math.round(Math.min(1, Math.max(0, c)) * 255),
  );
  return `rgba(${String(r)}, ${String(g)}, ${String(b)}, ${String(alpha)})`;
}

export function fontOf(values: Values): string {
  const italic = bool(values, 'italic') ? 'italic ' : '';
  const weight = str(values, 'weight', '700');
  return `${italic}${weight} ${String(num(values, 'size', 100))}px ${str(values, 'font', FONTS[0]?.value ?? 'sans-serif')}`;
}

let measurer: OffscreenCanvasRenderingContext2D | null = null;

/** How a text layer's lines lie around its anchor. */
export function textBlock(values: Values): TextBlock {
  if (typeof OffscreenCanvas !== 'undefined')
    measurer ??= new OffscreenCanvas(1, 1).getContext('2d');
  const context = measurer;
  if (context) {
    context.font = fontOf(values);
    context.letterSpacing = '0px';
  }
  return layoutText(
    str(values, 'text'),
    {
      size: num(values, 'size', 100),
      tracking: num(values, 'tracking'),
      leading: num(values, 'leading'),
      align: str(values, 'align', 'center') as TextAlign,
    },
    (line) => context?.measureText(line).width ?? line.length * num(values, 'size', 100) * 0.5,
  );
}

/** A layer's own box around its anchor, before placing: text's block or a shape's size. */
export function localBox(type: string, values: Values) {
  if (type === 'graphic-text') {
    const block = textBlock(values);
    const pad = bool(values, 'background') ? num(values, 'backgroundPadding', 20) : 0;
    return {
      left: block.left - pad,
      top: block.top - pad,
      width: block.width + pad * 2,
      height: block.height + pad * 2,
    };
  }
  const width = num(values, 'width', 400);
  const height = num(values, 'height', 200);
  return { left: -width / 2, top: -height / 2, width, height };
}

/** How far `frame` is through a clip, 0 to 1, which rolls and crawls move by. */
export function travelProgress(clip: { start: number; duration: number }, frame: number): number {
  return clip.duration <= 1 ? 0 : (frame - clip.start) / (clip.duration - 1);
}

/**
 * Where a layer's anchor is: its Position, moved along for a rolling or
 * crawling layer by `progress` (0 to 1 through its clip) so it enters from
 * the bottom or right edge of `frame` and leaves by the top or left.
 */
export function anchorAt(
  type: string,
  values: Values,
  frame: { width: number; height: number },
  progress: number,
): [number, number] {
  const [x = 0, y = 0] = vec(values, 'position', [frame.width / 2, frame.height / 2]);
  const travel = str(values, 'travel', 'none') as Travel;
  if (travel === 'none') return [x, y];
  const box = localBox(type, values);
  const scale = num(values, 'scale', 100) / 100;
  const p = Math.min(1, Math.max(0, progress));
  if (travel === 'roll') {
    const from = frame.height - box.top * scale;
    const to = -(box.top + box.height) * scale;
    return [x, from + (to - from) * p];
  }
  const from = frame.width - box.left * scale;
  const to = -(box.left + box.width) * scale;
  return [from + (to - from) * p, y];
}

/** The four corners of a layer on the graphic, clockwise from top left. */
export function layerCorners(
  type: string,
  values: Values,
  frame: { width: number; height: number },
  progress: number,
): [number, number][] {
  const box = localBox(type, values);
  const [x, y] = anchorAt(type, values, frame, progress);
  const scale = num(values, 'scale', 100) / 100;
  const angle = (num(values, 'rotation') * Math.PI) / 180;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const corners: [number, number][] = [
    [box.left, box.top],
    [box.left + box.width, box.top],
    [box.left + box.width, box.top + box.height],
    [box.left, box.top + box.height],
  ];
  return corners.map(([u, v]) => [x + u * cos - v * sin, y + u * sin + v * cos]);
}

/** Moves the canvas onto a layer's anchor, in target pixels `scale` per graphic pixel. */
function place(
  context: OffscreenCanvasRenderingContext2D,
  anchor: [number, number],
  values: Values,
  scale: number,
) {
  context.translate(anchor[0] * scale, anchor[1] * scale);
  context.rotate((num(values, 'rotation') * Math.PI) / 180);
  const size = num(values, 'scale', 100) / 100;
  context.scale(size * scale, size * scale);
  context.globalAlpha = Math.min(1, Math.max(0, num(values, 'opacity', 100) / 100));
}

/** Turns the layer's shadow on for the next thing drawn; offsets are in canvas pixels. */
function castShadow(context: OffscreenCanvasRenderingContext2D, values: Values, pixels: number) {
  if (!bool(values, 'shadow')) return;
  const angle = (num(values, 'shadowAngle', 135) * Math.PI) / 180;
  const distance = num(values, 'shadowDistance', 10) * pixels;
  context.shadowColor = cssColor(
    values,
    'shadowColor',
    [0, 0, 0],
    num(values, 'shadowOpacity', 75) / 100,
  );
  context.shadowOffsetX = Math.cos(angle) * distance;
  context.shadowOffsetY = Math.sin(angle) * distance;
  context.shadowBlur = num(values, 'shadowBlur', 10) * pixels;
}

function clearShadow(context: OffscreenCanvasRenderingContext2D) {
  context.shadowColor = 'transparent';
}

function drawText(context: OffscreenCanvasRenderingContext2D, values: Values, pixels: number) {
  const block = textBlock(values);
  if (bool(values, 'background')) {
    const pad = num(values, 'backgroundPadding', 20);
    context.fillStyle = cssColor(
      values,
      'backgroundColor',
      [0, 0, 0],
      num(values, 'backgroundOpacity', 75) / 100,
    );
    context.fillRect(
      block.left - pad,
      block.top - pad,
      block.width + pad * 2,
      block.height + pad * 2,
    );
  }
  context.font = fontOf(values);
  context.letterSpacing = `${String(
    letterSpacing({
      size: num(values, 'size', 100),
      tracking: num(values, 'tracking'),
      leading: 0,
      align: 'left',
    }),
  )}px`;
  context.textAlign = 'left';
  // The baseline where CSS puts it, with the font's ascent and descent
  // centred in the line, so the Type tool's field lies over the text drawn.
  context.textBaseline = 'alphabetic';
  const metrics = context.measureText('M');
  const baseline = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  const stroke = bool(values, 'stroke') && num(values, 'strokeWidth', 4) > 0;
  const fill = values.fill !== false;
  castShadow(context, values, pixels);
  if (stroke) {
    // Twice as wide, under the fill, so the stroke sits outside the letters.
    context.lineWidth = num(values, 'strokeWidth', 4) * 2;
    context.lineJoin = 'round';
    context.strokeStyle = cssColor(values, 'strokeColor', [0, 0, 0]);
    for (const line of block.lines) context.strokeText(line.text, line.x, line.y + baseline);
    clearShadow(context);
  }
  if (fill) {
    context.fillStyle = cssColor(values, 'fillColor', [1, 1, 1]);
    for (const line of block.lines) context.fillText(line.text, line.x, line.y + baseline);
  }
  clearShadow(context);
}

/** A path shape's points, in its own pixels around its middle; empty unless there are three. */
export function pathPoints(values: Values): [number, number][] {
  const flat = values.points;
  if (!Array.isArray(flat) || flat.length < 6) return [];
  const width = num(values, 'width', 400);
  const height = num(values, 'height', 200);
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < flat.length; i += 2)
    points.push([(flat[i] ?? 0) * width, (flat[i + 1] ?? 0) * height]);
  return points;
}

function shapePath(context: OffscreenCanvasRenderingContext2D, values: Values) {
  const width = num(values, 'width', 400);
  const height = num(values, 'height', 200);
  context.beginPath();
  const path = str(values, 'shape') === 'path' ? pathPoints(values) : [];
  if (path.length) {
    path.forEach(([x, y], i) => {
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.closePath();
  } else if (str(values, 'shape', 'rectangle') === 'ellipse')
    context.ellipse(0, 0, Math.abs(width) / 2, Math.abs(height) / 2, 0, 0, Math.PI * 2);
  else
    context.roundRect(
      -width / 2,
      -height / 2,
      width,
      height,
      Math.max(0, Math.min(num(values, 'radius'), Math.abs(width) / 2, Math.abs(height) / 2)),
    );
}

function drawShape(context: OffscreenCanvasRenderingContext2D, values: Values, pixels: number) {
  shapePath(context, values);
  castShadow(context, values, pixels);
  if (values.fill !== false) {
    context.fillStyle = cssColor(values, 'fillColor', [1, 1, 1]);
    context.fill();
    clearShadow(context);
  }
  if (bool(values, 'stroke') && num(values, 'strokeWidth', 4) > 0) {
    context.lineWidth = num(values, 'strokeWidth', 4);
    context.lineJoin = 'round';
    context.strokeStyle = cssColor(values, 'strokeColor', [0, 0, 0]);
    context.stroke();
  }
  clearShadow(context);
}

/**
 * Draws one layer onto `context`, whose pixels are `scale` times the
 * graphic's; `frame` is the graphic's size and `progress` how far through
 * its clip it is, for rolls and crawls.
 */
export function drawLayer(
  context: OffscreenCanvasRenderingContext2D,
  type: string,
  values: Values,
  scale: number,
  frame: { width: number; height: number },
  progress: number,
): void {
  context.save();
  place(context, anchorAt(type, values, frame, progress), values, scale);
  // Shadows are measured in canvas pixels, not the layer's.
  const pixels = scale * (num(values, 'scale', 100) / 100);
  if (type === 'graphic-text') drawText(context, values, pixels);
  else drawShape(context, values, pixels);
  context.restore();
}
