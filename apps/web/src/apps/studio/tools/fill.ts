/**
 * Paint Bucket and Gradient: fill the active layer (or its mask), inside
 * the selection when there is one.
 */
import { blendInto } from '../engine/blend';
import type { RGB } from '../engine/color';
import { renderDocument } from '../engine/composite';
import type { Doc } from '../engine/document';
import { renderGradient, twoColorStops, type GradientStop } from '../engine/gradient';
import { createMask, type Mask } from '../engine/mask';
import { magicWand, strokeMask, type StrokeLocation } from '../engine/mask-ops';
import { clonePixels, createPixels, fillPixels, type Pixels, type Point } from '../engine/pixels';
import { maskGrey, paintTarget, type PaintTarget } from './target';
import type { Tool, ToolApi } from './types';

/** Multiplies two document-sized masks; either may be missing. */
function intersect(a: Mask | null, b: Mask | null): Mask | null {
  if (!a || !b) return a ?? b;
  const out = createMask(a.width, a.height);
  for (let i = 0; i < out.data.length; i++) {
    out.data[i] = ((a.data[i] ?? 0) * (b.data[i] ?? 0)) / 255;
  }
  return out;
}

/**
 * Blends a document-sized `source` into the target's buffer, through a
 * document-sized mask, and commits it.
 */
export function paintDocSized(
  target: PaintTarget,
  source: Pixels,
  mask: Mask | null,
  options: { mode: Parameters<typeof blendInto>[2]['mode']; opacity: number; label: string },
): void {
  const result = clonePixels(target.pixels);
  blendInto(result, source, {
    mode: target.isMask ? 'normal' : options.mode,
    opacity: options.opacity,
    x: -target.x,
    y: -target.y,
    mask: mask ? { mask, x: -target.x, y: -target.y, outside: 0 } : null,
    preserveAlpha: target.preserveAlpha,
  });
  target.show(result, { x: 0, y: 0, width: result.width, height: result.height });
  target.finish(result, options.label);
}

/** The pixels the target holds, cut to the document. */
function targetInDoc(doc: Doc, target: PaintTarget): Pixels {
  const out = createPixels(doc.width, doc.height);
  const { pixels } = target;
  for (let y = 0; y < doc.height; y++) {
    const sy = y - target.y;
    if (sy < 0 || sy >= pixels.height) continue;
    const x0 = Math.max(0, target.x);
    const x1 = Math.min(doc.width, target.x + pixels.width);
    if (x1 <= x0) continue;
    const from = (sy * pixels.width + (x0 - target.x)) * 4;
    out.data.set(pixels.data.subarray(from, from + (x1 - x0) * 4), (y * doc.width + x0) * 4);
  }
  return out;
}

export const bucket: Tool = {
  cursor: () => 'crosshair',
  down: (api, p) => {
    const state = api.store.getState();
    const { doc, settings, foreground } = state;
    const x = Math.floor(p.point.x);
    const y = Math.floor(p.point.y);
    if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return null;
    const target = paintTarget(api);
    if (!target) return null;
    const { tolerance, contiguous, sampleAll, opacity, mode } = settings.bucket;
    const sample = sampleAll && !target.isMask ? renderDocument(doc) : targetInDoc(doc, target);
    const region = magicWand(sample, x, y, { tolerance, contiguous, antialias: true });
    const mask = intersect(region, doc.selection);
    const color = target.isMask ? maskGrey(foreground) : foreground;
    const source = fillPixels(createPixels(doc.width, doc.height), color.r, color.g, color.b);
    paintDocSized(target, source, mask, { mode, opacity, label: 'Paint Bucket' });
    return null;
  },
};

/** Fills the selection (or everything) with a colour, as Edit › Fill does. */
export function fillWith(
  api: ToolApi,
  source: 'foreground' | 'background' | 'black' | 'white' | 'gray' | RGB,
  options: {
    mode: Parameters<typeof blendInto>[2]['mode'];
    opacity: number;
    preserveAlpha?: boolean;
  },
): void {
  const state = api.store.getState();
  const target = paintTarget(api);
  if (!target) return;
  const colors = {
    foreground: state.foreground,
    background: state.background,
    black: { r: 0, g: 0, b: 0 },
    white: { r: 255, g: 255, b: 255 },
    gray: { r: 128, g: 128, b: 128 },
  };
  const picked = typeof source === 'string' ? colors[source] : source;
  const color = target.isMask ? maskGrey(picked) : picked;
  const { doc } = state;
  const pixels = fillPixels(createPixels(doc.width, doc.height), color.r, color.g, color.b);
  const kept = options.preserveAlpha ? { ...target, preserveAlpha: true } : target;
  paintDocSized(kept, pixels, doc.selection, { ...options, label: 'Fill' });
}

/** Edit › Stroke: paints a band along the selection’s edge. */
export function strokeWith(
  api: ToolApi,
  options: {
    width: number;
    color: RGB;
    location: StrokeLocation;
    mode: Parameters<typeof blendInto>[2]['mode'];
    opacity: number;
    preserveAlpha?: boolean;
  },
): void {
  const { doc } = api.store.getState();
  if (!doc.selection) return;
  const target = paintTarget(api);
  if (!target) return;
  const color = target.isMask ? maskGrey(options.color) : options.color;
  const pixels = fillPixels(createPixels(doc.width, doc.height), color.r, color.g, color.b);
  const band = strokeMask(doc.selection, options.width, options.location);
  const kept = options.preserveAlpha ? { ...target, preserveAlpha: true } : target;
  paintDocSized(kept, pixels, band, {
    mode: options.mode,
    opacity: options.opacity,
    label: 'Stroke',
  });
}

/** Keeps a drag to multiples of 45°. */
export function snap45(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const length = Math.hypot(dx, dy);
  return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
}

function gradientStops(api: ToolApi, isMask: boolean): GradientStop[] {
  const { settings, foreground, background } = api.store.getState();
  const stops = settings.gradient.stops ?? twoColorStops(foreground, background);
  return isMask ? stops.map((s) => ({ ...s, color: maskGrey(s.color) })) : stops;
}

export const gradient: Tool = {
  cursor: () => 'crosshair',
  down: (api, start) => {
    const { store } = api;
    const target = paintTarget(api);
    if (!target) return null;
    let end = start.point;
    return {
      move: (p) => {
        end = p.shift ? snap45(start.point, p.point) : p.point;
        store.getState().setInteraction({ kind: 'gradient', from: start.point, to: end });
      },
      up: () => {
        const state = store.getState();
        state.setInteraction(null);
        if (Math.hypot(end.x - start.point.x, end.y - start.point.y) < 1) return;
        const { doc, settings } = state;
        const { shape, reverse, dither, opacity, mode } = settings.gradient;
        const pixels = renderGradient(doc.width, doc.height, {
          shape,
          start: start.point,
          end,
          stops: gradientStops(api, target.isMask),
          reverse,
          dither,
        });
        paintDocSized(target, pixels, doc.selection, { mode, opacity, label: 'Gradient' });
      },
      cancel: () => store.getState().setInteraction(null),
    };
  },
};

export const FILL_TOOLS = { bucket, gradient };
