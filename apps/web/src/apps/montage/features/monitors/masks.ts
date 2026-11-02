/**
 * Mask editing in the Program monitor: where the picked mask's edge and
 * points land on the sequence, through its clip's Motion, the paths that
 * dragging a point or the whole mask, clicking its edge, or removing a
 * point make, and the path a mask drawn point by point gets. Points on screen are in sequence pixels; a mask's path is
 * in its clip's own pixels, as it's stored.
 */
import type { Id, Mask, Project, Sequence } from '../../shared/model/types';
import { apply, invert, videoLayersAt, type Matrix } from '../../shared/render/layers';
import { maskPoints } from '../../shared/render/masks';

export type Point = [number, number];

export interface MaskRef {
  clipId: Id;
  effectId: Id;
  maskId: Id;
}

export interface ShownMask {
  ref: MaskRef;
  shape: Mask['shape'];
  /** The mask's points at the playhead, in the clip's pixels. */
  path: Point[];
  /** Clip pixels to sequence pixels. */
  matrix: Matrix;
  /** The points to drag, on the sequence: a path's own, or a box's four corners. */
  handles: Point[];
  /** The mask's edge on the sequence, to draw. */
  outline: Point[];
}

/** Enough points round an ellipse for its edge to look smooth. */
const ELLIPSE_STEPS = 72;

type Bounds = [left: number, top: number, right: number, bottom: number];

function bounds(points: readonly Point[]): Bounds {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A box's corners, clockwise from its top left. */
function corners([left, top, right, bottom]: Bounds): Point[] {
  return [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ];
}

/** The points ellipse and rectangle masks are dragged by: their bounds' corners. */
function ownHandles(shape: Mask['shape'], path: Point[]): Point[] {
  return shape === 'path' ? path : corners(bounds(path));
}

function edge(shape: Mask['shape'], path: Point[]): Point[] {
  if (shape !== 'ellipse') return ownHandles(shape, path);
  const [left, top, right, bottom] = bounds(path);
  const [cx, cy, rx, ry] = [
    (left + right) / 2,
    (top + bottom) / 2,
    (right - left) / 2,
    (bottom - top) / 2,
  ];
  return Array.from({ length: ELLIPSE_STEPS }, (_, i): Point => {
    const angle = (i / ELLIPSE_STEPS) * Math.PI * 2;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)];
  });
}

/** The clip's layer at `frame`, unless it's out of the picture or only part of a transition. */
function layerOf(project: Project, sequence: Sequence, frame: number, clipId: Id) {
  return videoLayersAt(project, sequence, frame).find(
    (l) => l.clip.id === clipId && l.picture.kind !== 'transition',
  );
}

/**
 * Where the clip's pixels land on the sequence at `frame`, through its
 * Motion, or null when it isn't in the picture then.
 */
export function clipMatrix(
  project: Project,
  sequence: Sequence,
  frame: number,
  clipId: Id,
): Matrix | null {
  return layerOf(project, sequence, frame, clipId)?.matrix ?? null;
}

/**
 * The picked mask as it shows at `frame`, or null when its clip isn't in
 * the picture then (or is only part of a transition).
 */
export function shownMask(
  project: Project,
  sequence: Sequence,
  frame: number,
  ref: MaskRef,
): ShownMask | null {
  const layer = layerOf(project, sequence, frame, ref.clipId);
  const effect = layer?.clip.effects.find((e) => e.id === ref.effectId);
  const mask = effect?.masks.find((m) => m.id === ref.maskId);
  if (!layer || !mask) return null;
  const path = maskPoints(mask, layer.time);
  if (path.length < 2) return null;
  const place = ([x, y]: Point) => apply(layer.matrix, x, y);
  return {
    ref,
    shape: mask.shape,
    path,
    matrix: layer.matrix,
    handles: ownHandles(mask.shape, path).map(place),
    outline: edge(mask.shape, path).map(place),
  };
}

type Placed = Pick<ShownMask, 'shape' | 'path' | 'matrix'>;

function toClip(shown: Placed, [x, y]: Point): Point | null {
  const back = invert(shown.matrix);
  return back && apply(back, x, y);
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/** A path as a mask stores it: flat [x, y, …], to a tenth of a pixel. */
export function flatPath(points: readonly Point[]): number[] {
  return points.flatMap(([x, y]) => [tenth(x), tenth(y)]);
}

/**
 * Points clicked on the sequence as a mask path in the clip's pixels, flat
 * as it's stored; null under three points, which enclose nothing.
 */
export function drawnPath(points: readonly Point[], matrix: Matrix): number[] | null {
  const back = invert(matrix);
  if (!back || points.length < 3) return null;
  return flatPath(points.map(([x, y]) => apply(back, x, y)));
}

/**
 * The path with handle `index` dragged to `to`. A path's point goes
 * there; a box's corner does, with the opposite corner staying put.
 */
export function pointDragged(shown: Placed, index: number, to: Point): Point[] | null {
  const at = toClip(shown, to);
  if (!at) return null;
  if (shown.shape === 'path') return shown.path.map((p, i) => (i === index ? at : p));
  const fixed = corners(bounds(shown.path))[(index + 2) % 4];
  return fixed ? corners(bounds([fixed, at])) : null;
}

/** The path moved by a drag from `from` to `to`. */
export function maskMoved(shown: Placed, from: Point, to: Point): Point[] | null {
  const a = toClip(shown, from);
  const b = toClip(shown, to);
  if (!a || !b) return null;
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  return shown.path.map(([x, y]) => [x + dx, y + dy]);
}

/**
 * A path with a new point on its edge nearest `at`, if that's within
 * `reach` sequence pixels, and where it went in the path.
 */
export function pointAdded(
  shown: ShownMask,
  at: Point,
  reach: number,
): { path: Point[]; index: number } | null {
  if (shown.shape !== 'path') return null;
  const n = shown.handles.length;
  let best: { distance: number; after: number; t: number } | null = null;
  for (let i = 0; i < n; i++) {
    const [ax, ay] = shown.handles[i] ?? [0, 0];
    const [bx, by] = shown.handles[(i + 1) % n] ?? [0, 0];
    const [dx, dy] = [bx - ax, by - ay];
    const length = dx * dx + dy * dy;
    if (length === 0) continue;
    const t = Math.min(1, Math.max(0, ((at[0] - ax) * dx + (at[1] - ay) * dy) / length));
    const distance = Math.hypot(ax + dx * t - at[0], ay + dy * t - at[1]);
    if (distance <= reach && (!best || distance < best.distance)) best = { distance, after: i, t };
  }
  if (!best) return null;
  const { after, t } = best;
  const [ax, ay] = shown.path[after] ?? [0, 0];
  const [bx, by] = shown.path[(after + 1) % n] ?? [0, 0];
  // Motion's matrix keeps proportions along a line, so the clip point is as far along.
  const point: Point = [ax + (bx - ax) * t, ay + (by - ay) * t];
  const path = [...shown.path];
  path.splice(after + 1, 0, point);
  return { path, index: after + 1 };
}

/** A path without point `index`, keeping at least three. */
export function pointRemoved(shown: Placed, index: number): Point[] | null {
  if (shown.shape !== 'path' || shown.path.length <= 3) return null;
  return shown.path.filter((_, i) => i !== index);
}
