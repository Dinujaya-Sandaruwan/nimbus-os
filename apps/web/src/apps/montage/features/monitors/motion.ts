/**
 * Motion direct manipulation in the Program monitor, as in Premiere: the
 * box around each clip's picture as Motion places it, which part of the
 * selected one's box a press is on, and what dragging there does to its
 * Position, Scale and Rotation. Points are in sequence pixels.
 */
import { insideCorners, isGraphicClip } from '../../shared/graphics/scene';
import type { Clip, Effect, Project, Sequence } from '../../shared/model/types';
import { apply, videoLayersAt } from '../../shared/render/layers';
import { boolAt, effectOf, numberAt, pointAt } from '../../shared/render/params';

export type Point = [number, number];

export interface MotionBox {
  clip: Clip;
  motion: Effect;
  /** The picture's corners, clockwise from its top left. */
  corners: [Point, Point, Point, Point];
  /** Where the anchor point lands, which the picture scales and turns about. */
  position: Point;
  scale: number;
  scaleWidth: number;
  uniform: boolean;
  rotation: number;
}

/**
 * The boxes of the clips showing at `frame`, topmost first. Transitions,
 * adjustment layers and graphics (whose layers are moved instead) have none.
 */
export function motionBoxes(project: Project, sequence: Sequence, frame: number): MotionBox[] {
  const boxes: MotionBox[] = [];
  for (const layer of videoLayersAt(project, sequence, frame).reverse()) {
    const kind = layer.picture.kind;
    if (kind === 'transition' || kind === 'adjustment' || isGraphicClip(project, layer.clip))
      continue;
    const motion = effectOf(layer.clip, 'motion');
    if (!motion) continue;
    const { width: w, height: h, matrix, time } = layer;
    const corner = (x: number, y: number) => apply(matrix, x, y);
    const [px, py] = pointAt(motion, 'position', time, [sequence.width / 2, sequence.height / 2]);
    boxes.push({
      clip: layer.clip,
      motion,
      corners: [corner(0, 0), corner(w, 0), corner(w, h), corner(0, h)],
      position: [px, py],
      scale: numberAt(motion, 'scale', time, 100),
      scaleWidth: numberAt(motion, 'scaleWidth', time, 100),
      uniform: boolAt(motion, 'uniformScale', true),
      rotation: numberAt(motion, 'rotation', time, 0),
    });
  }
  return boxes;
}

/** The topmost box with `point` inside it. */
export function motionAt(boxes: readonly MotionBox[], point: Point): MotionBox | null {
  return boxes.find((box) => insideCorners(box.corners, point)) ?? null;
}

export type MotionHandle = { kind: 'move' } | { kind: 'scale' | 'rotate'; corner: number };

/**
 * What a press at `point` on the box does: a corner scales, inside moves,
 * and just outside a corner turns. `reach` is how near counts, in
 * sequence pixels.
 */
export function handleAt(box: MotionBox, point: Point, reach: number): MotionHandle | null {
  const near = (limit: number) =>
    box.corners.findIndex((c) => Math.hypot(c[0] - point[0], c[1] - point[1]) <= limit);
  const corner = near(reach);
  if (corner >= 0) return { kind: 'scale', corner };
  if (insideCorners(box.corners, point)) return { kind: 'move' };
  const outside = near(reach * 3);
  return outside >= 0 ? { kind: 'rotate', corner: outside } : null;
}

const tenth = (value: number) => Math.round(value * 10) / 10;

/** Position after dragging from `from` to `to`; `straight` keeps it on one axis. */
export function moved(box: MotionBox, from: Point, to: Point, straight: boolean): Point {
  let dx = to[0] - from[0];
  let dy = to[1] - from[1];
  if (straight) {
    if (Math.abs(dx) > Math.abs(dy)) dy = 0;
    else dx = 0;
  }
  return [tenth(box.position[0] + dx), tenth(box.position[1] + dy)];
}

/** Scale (and Scale Width when not uniform) after dragging a corner from `from` to `to`. */
export function scaled(
  box: MotionBox,
  from: Point,
  to: Point,
): { scale: number; scaleWidth?: number } {
  const [px, py] = box.position;
  const start = Math.hypot(from[0] - px, from[1] - py);
  const ratio = start > 0 ? Math.hypot(to[0] - px, to[1] - py) / start : 1;
  const clamp = (value: number) => Math.min(10000, Math.max(0, tenth(value * ratio)));
  return box.uniform
    ? { scale: clamp(box.scale) }
    : { scale: clamp(box.scale), scaleWidth: clamp(box.scaleWidth) };
}

/** How far, in degrees clockwise, the pointer went round `center` from `from` to `to`. */
export function turned(center: Point, from: Point, to: Point): number {
  const angle = (p: Point) => Math.atan2(p[1] - center[1], p[0] - center[0]);
  let degrees = ((angle(to) - angle(from)) * 180) / Math.PI;
  if (degrees > 180) degrees -= 360;
  if (degrees <= -180) degrees += 360;
  return degrees;
}

/** Rotation for a drag that has turned `by` degrees in all; `steps` snaps to 15°. */
export function rotation(box: MotionBox, by: number, steps: boolean): number {
  const value = box.rotation + by;
  return steps ? Math.round(value / 15) * 15 : tenth(value);
}
