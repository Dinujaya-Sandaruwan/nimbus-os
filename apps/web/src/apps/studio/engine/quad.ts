/**
 * Four-cornered boxes for Free Transform: corners run top-left, top-right,
 * bottom-right, bottom-left. Scaling works in the box's own axes, so a
 * rotated or skewed box scales along its edges.
 */
import { createMask, type Mask } from './mask';
import { createPixels, type Point, type Rect } from './pixels';
import {
  applyMatrix,
  invertMatrix,
  squareToQuad,
  transformPixels,
  type Interpolation,
} from './transform';

export type Quad = [Point, Point, Point, Point];

export function rectToQuad(rect: Rect): Quad {
  const { x, y, width, height } = rect;
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

export function quadCentre(quad: Quad): Point {
  return {
    x: (quad[0].x + quad[1].x + quad[2].x + quad[3].x) / 4,
    y: (quad[0].y + quad[1].y + quad[2].y + quad[3].y) / 4,
  };
}

export function quadBounds(quad: Quad): Rect {
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const mapQuad = (quad: Quad, f: (p: Point) => Point): Quad => [
  f(quad[0]),
  f(quad[1]),
  f(quad[2]),
  f(quad[3]),
];

export function translateQuad(quad: Quad, dx: number, dy: number): Quad {
  return mapQuad(quad, (p) => ({ x: p.x + dx, y: p.y + dy }));
}

/** Turns the box by `degrees` clockwise about `about` (its centre by default). */
export function rotateQuad(quad: Quad, degrees: number, about = quadCentre(quad)): Quad {
  const r = (degrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return mapQuad(quad, (p) => {
    const dx = p.x - about.x;
    const dy = p.y - about.y;
    return { x: about.x + dx * cos - dy * sin, y: about.y + dx * sin + dy * cos };
  });
}

/**
 * Mirrors the content: the corners trade places, so the image flips while
 * the box stays where it is.
 */
export function flipQuad(quad: Quad, horizontal: boolean): Quad {
  const [a, b, c, d] = quad;
  return horizontal ? [b, a, d, c] : [d, c, b, a];
}

/** The box's own axes: along the top edge and down the left edge. */
interface Frame {
  origin: Point;
  u: Point;
  v: Point;
}

const frameOf = (quad: Quad): Frame => ({
  origin: quad[0],
  u: { x: quad[1].x - quad[0].x, y: quad[1].y - quad[0].y },
  v: { x: quad[3].x - quad[0].x, y: quad[3].y - quad[0].y },
});

/** A point in the frame's coordinates, where the box's corners are 0 and 1. */
function toFrame(frame: Frame, p: Point): Point {
  const { u, v, origin } = frame;
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-9) return { x: 0, y: 0 };
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return { x: (dx * v.y - dy * v.x) / det, y: (u.x * dy - u.y * dx) / det };
}

function fromFrame(frame: Frame, p: Point): Point {
  const { u, v, origin } = frame;
  return { x: origin.x + p.x * u.x + p.y * v.x, y: origin.y + p.x * u.y + p.y * v.y };
}

/** Handle positions in frame coordinates: corners then edge midpoints. */
export const HANDLE_COORDS: Point[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
  { x: 0.5, y: 0 },
  { x: 1, y: 0.5 },
  { x: 0.5, y: 1 },
  { x: 0, y: 0.5 },
];

export interface ScaleOptions {
  /** Keep the width-to-height ratio. */
  proportional: boolean;
  /** Scale about the centre instead of the opposite handle. */
  fromCentre: boolean;
}

/**
 * Drags handle `index` (see HANDLE_COORDS) of `quad` to `to`, scaling
 * the box along its own axes.
 */
export function scaleQuad(quad: Quad, index: number, to: Point, options: ScaleOptions): Quad {
  const handle = HANDLE_COORDS[index];
  if (!handle) return quad;
  const frame = frameOf(quad);
  const anchor = options.fromCentre ? { x: 0.5, y: 0.5 } : { x: 1 - handle.x, y: 1 - handle.y };
  const target = toFrame(frame, to);
  const alongX = handle.x !== 0.5;
  const alongY = handle.y !== 0.5;
  let sx = alongX ? (target.x - anchor.x) / (handle.x - anchor.x) : 1;
  let sy = alongY ? (target.y - anchor.y) / (handle.y - anchor.y) : 1;
  if (options.proportional) {
    if (alongX && alongY) {
      const s = Math.max(Math.abs(sx), Math.abs(sy));
      sx = Math.sign(sx || 1) * s;
      sy = Math.sign(sy || 1) * s;
    } else if (alongX) {
      sy = Math.abs(sx);
    } else {
      sx = Math.abs(sy);
    }
  }
  // Collapsing an axis to nothing can't be undone by dragging back.
  if (Math.abs(sx) < 1e-3) sx = 1e-3;
  if (Math.abs(sy) < 1e-3) sy = 1e-3;
  return mapQuad(quad, (p) => {
    const c = toFrame(frame, p);
    return fromFrame(frame, {
      x: anchor.x + (c.x - anchor.x) * sx,
      y: anchor.y + (c.y - anchor.y) * sy,
    });
  });
}

/** Slides edge handle `index` (4–7) by `delta` along its edge. */
export function skewQuad(quad: Quad, index: number, delta: Point): Quad {
  const edges: Record<number, [number, number]> = { 4: [0, 1], 5: [1, 2], 6: [2, 3], 7: [3, 0] };
  const edge = edges[index];
  if (!edge) return quad;
  const [i, j] = edge;
  const a = quad[i];
  const b = quad[j];
  if (!a || !b) return quad;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  const along = (delta.x * dx + delta.y * dy) / length;
  const shift = { x: (dx / length) * along, y: (dy / length) * along };
  const next = [...quad] as Quad;
  next[i] = { x: a.x + shift.x, y: a.y + shift.y };
  next[j] = { x: b.x + shift.x, y: b.y + shift.y };
  return next;
}

/** Moves corner `index` (0–3) freely. */
export function distortQuad(quad: Quad, index: number, to: Point): Quad {
  const next = [...quad] as Quad;
  if (index >= 0 && index < 4) next[index] = to;
  return next;
}

/**
 * Perspective: moving a corner moves its neighbour along the same edge
 * the opposite way, keeping the box symmetric.
 */
export function perspectiveQuad(quad: Quad, index: number, to: Point): Quad {
  const corner = quad[index];
  if (!corner || index > 3) return quad;
  const dx = to.x - corner.x;
  const dy = to.y - corner.y;
  const frame = frameOf(quad);
  const u = Math.hypot(frame.u.x, frame.u.y) || 1;
  const v = Math.hypot(frame.v.x, frame.v.y) || 1;
  // Along the top or bottom edge, the neighbour is across; otherwise above or below.
  const alongU = Math.abs((dx * frame.u.x + dy * frame.u.y) / u);
  const alongV = Math.abs((dx * frame.v.x + dy * frame.v.y) / v);
  const partner = alongU >= alongV ? [1, 0, 3, 2][index] : [3, 2, 1, 0][index];
  const next = [...quad] as Quad;
  next[index] = to;
  const other = partner === undefined ? undefined : quad[partner];
  if (partner !== undefined && other) {
    const unit = alongU >= alongV ? frame.u : frame.v;
    const len = alongU >= alongV ? u : v;
    const along = (dx * unit.x + dy * unit.y) / len;
    next[partner] = { x: other.x - (unit.x / len) * along, y: other.y - (unit.y / len) * along };
  }
  return next;
}

/** The angle, in degrees, of the box's top edge. */
export function quadAngle(quad: Quad): number {
  return (Math.atan2(quad[1].y - quad[0].y, quad[1].x - quad[0].x) * 180) / Math.PI;
}

/** True when the box is `rect` moved by whole pixels, so pixels can move as they are. */
export function wholeTranslation(rect: Rect, quad: Quad): Point | null {
  const dx = quad[0].x - rect.x;
  const dy = quad[0].y - rect.y;
  if (Math.abs(dx - Math.round(dx)) > 1e-6 || Math.abs(dy - Math.round(dy)) > 1e-6) return null;
  const moved = translateQuad(rectToQuad(rect), dx, dy);
  const same = moved.every(
    (p, i) =>
      Math.abs(p.x - (quad[i]?.x ?? NaN)) < 1e-6 && Math.abs(p.y - (quad[i]?.y ?? NaN)) < 1e-6,
  );
  return same ? { x: Math.round(dx), y: Math.round(dy) } : null;
}

/** Where a point of `rect` ends up when `rect` is warped onto `quad`. */
export function quadMapper(rect: Rect, quad: Quad): (p: Point) => Point {
  const m = squareToQuad(quad);
  return (p) => applyMatrix(m, (p.x - rect.x) / rect.width, (p.y - rect.y) / rect.height);
}

/** The inverse of quadMapper: which point of `rect` lands on a point. */
export function quadUnmapper(rect: Rect, quad: Quad): (p: Point) => Point {
  const m = invertMatrix(squareToQuad(quad));
  return (p) => {
    const uv = applyMatrix(m, p.x, p.y);
    return { x: rect.x + uv.x * rect.width, y: rect.y + uv.y * rect.height };
  };
}

/** True when a point lies inside the box. */
export function quadContains(quad: Quad, p: Point): boolean {
  let inside = false;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const a = quad[i];
    const b = quad[j];
    if (!a || !b) continue;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Warps a document-sized mask as if the part inside `rect` were stretched
 * onto `quad`; the result is document-sized too.
 */
export function transformMask(
  mask: Mask,
  rect: Rect,
  quad: Quad,
  method: Interpolation = 'bilinear',
): Mask {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(mask.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(mask.height, Math.ceil(rect.y + rect.height));
  const out = createMask(mask.width, mask.height);
  if (x1 <= x0 || y1 <= y0) return out;
  const part = createPixels(x1 - x0, y1 - y0);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      part.data[((y - y0) * part.width + (x - x0)) * 4 + 3] = mask.data[y * mask.width + x] ?? 0;
    }
  }
  // The box of the part actually copied, warped onto where it goes.
  const map = quadMapper(rect, quad);
  const partQuad = mapQuad(rectToQuad({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 }), map);
  const warped = transformPixels(part, partQuad, method);
  for (let y = 0; y < warped.pixels.height; y++) {
    const dy = y + warped.y;
    if (dy < 0 || dy >= mask.height) continue;
    for (let x = 0; x < warped.pixels.width; x++) {
      const dx = x + warped.x;
      if (dx < 0 || dx >= mask.width) continue;
      out.data[dy * mask.width + dx] =
        warped.pixels.data[(y * warped.pixels.width + x) * 4 + 3] ?? 0;
    }
  }
  return out;
}
