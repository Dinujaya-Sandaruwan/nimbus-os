/**
 * Pinball physics: a ball against capsules (walls, posts, targets) and
 * the flippers, which are tapered capsules that turn about their pivots.
 * Everything is two-dimensional; the table's slope shows up only as
 * gravity pulling the ball towards the flippers.
 */
import { BALL_RADIUS, type FlipperSpec } from './table';

/** Table slope as gravity, units per second squared. */
export const GRAVITY = 1150;
export const MAX_SPEED = 2600;
/** Tangential grip of walls; takes a share of the sliding speed per hit. */
const WALL_FRICTION = 0.04;

/** Flipper swing speeds in radians per second. */
const FLIP_UP_SPEED = 26;
const FLIP_DOWN_SPEED = 15;
/** Contacts gentler than this don't bounce, so a cradled ball settles. */
const SETTLE_SPEED = 90;

export class Ball {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** Position at the previous update, for drawing between updates. */
  px = 0;
  py = 0;
  readonly r = BALL_RADIUS;

  place(x: number, y: number): void {
    this.x = this.px = x;
    this.y = this.py = y;
    this.vx = this.vy = 0;
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vy);
  }

  /** Moves the ball for one sub-step, under gravity. */
  move(dt: number): void {
    this.vy += GRAVITY * dt;
    const speed = this.speed;
    if (speed > MAX_SPEED) {
      this.vx *= MAX_SPEED / speed;
      this.vy *= MAX_SPEED / speed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }
}

/** The last contact's normal, shared to avoid allocating per hit. */
export const contact = { nx: 0, ny: 0 };

/**
 * Bounces the ball off a capsule from (ax, ay) to (bx, by) of radius `r`.
 * Returns the speed it hit with, or -1 when it didn't touch. Contacts the
 * ball is already leaving return 0.
 */
export function hitCapsule(
  ball: Ball,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
  bounce: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const length2 = dx * dx + dy * dy;
  let t = length2 > 0 ? ((ball.x - ax) * dx + (ball.y - ay) * dy) / length2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return hitPoint(ball, ax + dx * t, ay + dy * t, r, bounce);
}

/** Bounces the ball off a circle; like `hitCapsule`. */
export function hitCircle(ball: Ball, x: number, y: number, r: number, bounce: number): number {
  return hitPoint(ball, x, y, r, bounce);
}

function hitPoint(ball: Ball, cx: number, cy: number, r: number, bounce: number): number {
  const ox = ball.x - cx;
  const oy = ball.y - cy;
  const reach = ball.r + r;
  const d2 = ox * ox + oy * oy;
  if (d2 >= reach * reach) return -1;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = ox / d;
  const ny = oy / d;
  contact.nx = nx;
  contact.ny = ny;
  ball.x = cx + nx * reach;
  ball.y = cy + ny * reach;
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn >= 0) return 0;
  // A resting ball neither bounces nor grips, so it rolls freely.
  const impact = -vn >= SETTLE_SPEED;
  const e = impact ? bounce : 0;
  const grip = impact ? 1 - WALL_FRICTION : 1;
  // Normal bounce, and a little grip along the surface.
  const tx = ball.vx - vn * nx;
  const ty = ball.vy - vn * ny;
  ball.vx = tx * grip - e * vn * nx;
  ball.vy = ty * grip - e * vn * ny;
  return -vn;
}

/** Whether the ball is on the side of the line its normal points to. */
export function sideOf(ball: Ball, ax: number, ay: number, bx: number, by: number): number {
  // Normal is the segment's direction turned left (y down): (dy, -dx).
  return (ball.x - ax) * (by - ay) - (ball.y - ay) * (bx - ax);
}

export class Flipper {
  angle: number;
  /** Angle at the previous update, for drawing between updates. */
  prevAngle: number;
  omega = 0;
  held = false;

  constructor(readonly spec: FlipperSpec) {
    this.angle = this.prevAngle = spec.rest;
  }

  /** How far it is raised, 0 (down) to 1 (up). */
  get lift(): number {
    return (this.angle - this.spec.rest) / (this.spec.up - this.spec.rest);
  }

  reset(): void {
    this.angle = this.prevAngle = this.spec.rest;
    this.omega = 0;
    this.held = false;
  }

  /** Swings towards up or down for one sub-step. */
  move(dt: number): void {
    const target = this.held ? this.spec.up : this.spec.rest;
    const speed = this.held ? FLIP_UP_SPEED : FLIP_DOWN_SPEED;
    const delta = target - this.angle;
    const most = speed * dt;
    if (Math.abs(delta) <= most) {
      this.omega = delta / dt;
      this.angle = target;
    } else {
      this.omega = Math.sign(delta) * speed;
      this.angle += this.omega * dt;
    }
  }

  /**
   * Bounces the ball off the flipper, giving it the speed of the part of
   * the bat it met: a moving flipper hits hardest near its tip. Returns the
   * speed of the hit, or -1 when they didn't touch.
   */
  hit(ball: Ball): number {
    const { x, y, length, base, tip } = this.spec;
    const ex = Math.cos(this.angle) * length;
    const ey = Math.sin(this.angle) * length;
    let t = ((ball.x - x) * ex + (ball.y - y) * ey) / (length * length);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = x + ex * t;
    const cy = y + ey * t;
    const reach = ball.r + base + (tip - base) * t;
    const ox = ball.x - cx;
    const oy = ball.y - cy;
    const d2 = ox * ox + oy * oy;
    if (d2 >= reach * reach) return -1;
    const d = Math.sqrt(d2) || 0.0001;
    const nx = ox / d;
    const ny = oy / d;
    contact.nx = nx;
    contact.ny = ny;
    ball.x = cx + nx * reach;
    ball.y = cy + ny * reach;
    // The bat's own velocity where the ball touches it.
    const ux = -this.omega * (cy - y);
    const uy = this.omega * (cx - x);
    const rvx = ball.vx - ux;
    const rvy = ball.vy - uy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return 0;
    const e = -vn < SETTLE_SPEED ? 0 : 0.42;
    ball.vx -= (1 + e) * vn * nx;
    ball.vy -= (1 + e) * vn * ny;
    return -vn;
  }
}
