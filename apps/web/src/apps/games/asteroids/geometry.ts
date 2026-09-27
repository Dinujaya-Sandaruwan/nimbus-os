/**
 * Space Rocks geometry: the wrapping playfield, the shapes of the ship,
 * rocks and saucers, and the hit tests between them.
 */
import { rand, randInt } from '../engine';

export const WIDTH = 800;
export const HEIGHT = 600;

/** A shape is an outline of x, y pairs around its centre, pointing along +x. */
export type Shape = readonly number[];

/** The ship: a nose, two rear tips and a notch between them for the engine. */
export const SHIP: Shape = [15, 0, -10, -9, -6, -5.5, -6, 5.5, -10, 9];
/** The points of the ship that can touch a rock: nose and rear tips. */
export const HULL: Shape = [15, 0, -10, -9, -10, 9];
export const SHIP_RADIUS = 10;

/** A saucer drawn at radius 1: a hull, its rim line and a dome on top. */
export const SAUCER_HULL: Shape = [-1, 0, -0.45, -0.34, 0.45, -0.34, 1, 0, 0.45, 0.36, -0.45, 0.36];
export const SAUCER_RIM: Shape = [-1, 0, 1, 0];
export const SAUCER_DOME: Shape = [-0.3, -0.34, -0.18, -0.68, 0.18, -0.68, 0.3, -0.34];

/** Rock sizes: large, medium, small. */
export type RockSize = 0 | 1 | 2;
export const ROCK_RADIUS = [46, 25, 13] as const;
export const ROCK_POINTS = [20, 50, 100] as const;
/** Shots it takes to clear a rock and all its pieces. */
export const ROCK_UNITS = [7, 3, 1] as const;
/** Drift speed range of each size, in units per second. */
export const ROCK_SPEED = [
  [28, 62],
  [55, 105],
  [85, 150],
] as const;

export interface Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: RockSize;
  shape: Shape;
  /** Distance of the furthest and nearest corners from the centre. */
  outer: number;
  inner: number;
  dead: boolean;
}

export interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  alive: boolean;
  thrusting: boolean;
  /** Seconds of spawn protection left, and of hyperspace left. */
  shield: number;
  hyper: number;
}

export interface Saucer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** The small one aims; the big one shoots anywhere. */
  small: boolean;
  /** Seconds to the next change of course, and to the next shot. */
  turn: number;
  reload: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** A line segment tumbling away from something that blew up. */
export interface Debris {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  half: number;
  life: number;
  ttl: number;
  color: string;
}

export const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** The shortest way from one coordinate to another, across an edge if nearer. */
export function wrapDelta(delta: number, size: number): number {
  if (delta > size / 2) return delta - size;
  if (delta < -size / 2) return delta + size;
  return delta;
}

const offsets: number[] = [];

/**
 * Where something of radius `r` has to be drawn so it slides across an
 * edge instead of popping: its own place plus copies past the edges it
 * overlaps, as dx, dy pairs. The array is reused by the next call.
 */
export function wrapOffsets(x: number, y: number, r: number, wrapX = true): readonly number[] {
  offsets.length = 0;
  offsets.push(0, 0);
  const dx = !wrapX ? 0 : x < r ? WIDTH : x > WIDTH - r ? -WIDTH : 0;
  const dy = y < r ? HEIGHT : y > HEIGHT - r ? -HEIGHT : 0;
  if (dx !== 0) offsets.push(dx, 0);
  if (dy !== 0) offsets.push(0, dy);
  if (dx !== 0 && dy !== 0) offsets.push(dx, dy);
  return offsets;
}

/** A craggy outline, with the odd deep notch, around a radius. */
export function rockShape(radius: number): { shape: Shape; outer: number; inner: number } {
  const count = randInt(9, 12);
  const shape: number[] = [];
  let outer = 0;
  let inner = radius;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand(-0.17, 0.17);
    const r = radius * (Math.random() < 0.18 ? rand(0.56, 0.7) : rand(0.82, 1.06));
    shape.push(Math.cos(angle) * r, Math.sin(angle) * r);
    outer = Math.max(outer, r);
    inner = Math.min(inner, r);
  }
  return { shape, outer, inner };
}

/** Whether a point, relative to a shape's centre and unrotated, is inside it. */
export function insideShape(shape: Shape, x: number, y: number): boolean {
  let inside = false;
  const n = shape.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const xi = shape[i] ?? 0;
    const yi = shape[i + 1] ?? 0;
    const xj = shape[j] ?? 0;
    const yj = shape[j + 1] ?? 0;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point on the playfield is inside a rock, across edges too. */
export function hitsRock(rock: Rock, x: number, y: number): boolean {
  const dx = wrapDelta(x - rock.x, WIDTH);
  const dy = wrapDelta(y - rock.y, HEIGHT);
  if (dx * dx + dy * dy > rock.outer * rock.outer) return false;
  const cos = Math.cos(rock.angle);
  const sin = Math.sin(rock.angle);
  return insideShape(rock.shape, dx * cos + dy * sin, -dx * sin + dy * cos);
}

/** Whether a point is inside a saucer's oval hull. Saucers don't wrap sideways. */
export function hitsSaucer(saucer: Saucer, x: number, y: number, margin = 0): boolean {
  const dx = (x - saucer.x) / (saucer.radius + margin);
  const dy = wrapDelta(y - saucer.y, HEIGHT) / (saucer.radius * 0.5 + margin);
  return dx * dx + dy * dy < 1;
}

/** Squared distance between two points, the short way round. */
export function distance2(ax: number, ay: number, bx: number, by: number): number {
  const dx = wrapDelta(ax - bx, WIDTH);
  const dy = wrapDelta(ay - by, HEIGHT);
  return dx * dx + dy * dy;
}

/**
 * Breaks an outline into its edges, flying apart from `x`, `y`: the
 * wreckage of a ship, saucer or rock.
 */
export function shatter(
  out: Debris[],
  shape: Shape,
  from: { x: number; y: number; vx: number; vy: number },
  angle: number,
  scale: number,
  color: string,
  options: { count?: number; speed?: [number, number]; life?: [number, number] } = {},
): void {
  const { speed = [20, 80], life = [1.2, 2.2] } = options;
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  const corners = shape.length / 2;
  const count = Math.min(options.count ?? corners, corners);
  const first = randInt(0, corners - 1);
  for (let k = 0; k < count; k++) {
    const i = ((first + k) % corners) * 2;
    const j = ((first + k + 1) % corners) * 2;
    const ax = (shape[i] ?? 0) * cos - (shape[i + 1] ?? 0) * sin;
    const ay = (shape[i] ?? 0) * sin + (shape[i + 1] ?? 0) * cos;
    const bx = (shape[j] ?? 0) * cos - (shape[j + 1] ?? 0) * sin;
    const by = (shape[j] ?? 0) * sin + (shape[j + 1] ?? 0) * cos;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    const heading = Math.atan2(my, mx) + rand(-0.4, 0.4);
    const push = rand(...speed);
    const ttl = rand(...life);
    out.push({
      x: from.x + mx,
      y: from.y + my,
      vx: from.vx * 0.4 + Math.cos(heading) * push,
      vy: from.vy * 0.4 + Math.sin(heading) * push,
      angle: Math.atan2(by - ay, bx - ax),
      spin: rand(-5, 5),
      half: Math.hypot(bx - ax, by - ay) / 2,
      life: ttl,
      ttl,
      color,
    });
  }
}

/** Whether the ship touches a rock: its nose or rear tips inside it, or its body deep in. */
export function shipHitsRock(ship: Ship, rock: Rock): boolean {
  const near = rock.outer + 16;
  const d2 = distance2(ship.x, ship.y, rock.x, rock.y);
  if (d2 > near * near) return false;
  const core = rock.inner + 5;
  if (d2 < core * core) return true;
  const cos = Math.cos(ship.angle);
  const sin = Math.sin(ship.angle);
  for (let i = 0; i < HULL.length; i += 2) {
    const lx = HULL[i] ?? 0;
    const ly = HULL[i + 1] ?? 0;
    if (hitsRock(rock, ship.x + lx * cos - ly * sin, ship.y + lx * sin + ly * cos)) return true;
  }
  return false;
}

export function saucerHitsRock(saucer: Saucer, rock: Rock): boolean {
  const reach = rock.inner + saucer.radius * 0.6;
  const dx = saucer.x - rock.x;
  const dy = wrapDelta(saucer.y - rock.y, HEIGHT);
  return dx * dx + dy * dy < reach * reach;
}
