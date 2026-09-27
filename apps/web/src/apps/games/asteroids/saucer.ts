/**
 * The flying saucers: a big one that drifts across firing anywhere, and
 * a small one that shows up at higher scores and aims at the ship.
 */
import { pick, rand } from '../engine';
import { HEIGHT, WIDTH, wrap, wrapDelta, type Bullet, type Saucer, type Ship } from './geometry';

export const SAUCER_POINTS = { big: 200, small: 1000 } as const;
const SHOT_SPEED = 290;
const SHOT_LIFE = 1.5;

/** A saucer coming in from one side; small ones get likelier as the score grows. */
export function createSaucer(score: number): Saucer {
  const chance = score < 3000 ? 0 : score < 12_000 ? 0.4 : 0.75;
  const small = Math.random() < chance;
  const radius = small ? 11 : 21;
  const dir = Math.random() < 0.5 ? 1 : -1;
  return {
    x: dir > 0 ? -radius : WIDTH + radius,
    y: rand(60, HEIGHT - 60),
    vx: dir * (small ? 130 : 85),
    vy: 0,
    radius,
    small,
    turn: rand(0.6, 1.4),
    reload: rand(0.6, 1),
  };
}

/**
 * Flies a saucer on: across the screen (wrapping only top to bottom),
 * zig-zagging now and then. Says whether it has left, or wants to fire.
 */
export function flySaucer(saucer: Saucer, dt: number): 'gone' | 'fire' | null {
  saucer.x += saucer.vx * dt;
  saucer.y = wrap(saucer.y + saucer.vy * dt, HEIGHT);
  if (saucer.x < -saucer.radius * 2 || saucer.x > WIDTH + saucer.radius * 2) return 'gone';
  saucer.turn -= dt;
  if (saucer.turn <= 0) {
    saucer.turn = rand(0.6, 1.6);
    saucer.vy = pick([-1, 0, 0, 1]) * Math.abs(saucer.vx) * 0.75;
  }
  saucer.reload -= dt;
  if (saucer.reload > 0) return null;
  saucer.reload = saucer.small ? rand(0.65, 1) : rand(1, 1.5);
  return 'fire';
}

/** A saucer's shot: the small one aims, sharper as the score climbs. */
export function saucerShot(saucer: Saucer, ship: Ship, score: number): Bullet {
  let angle = rand(0, Math.PI * 2);
  if (saucer.small && ship.alive && ship.hyper <= 0) {
    const spread = Math.max(0.04, 0.5 - score / 50_000);
    const dx = wrapDelta(ship.x - saucer.x, WIDTH);
    const dy = wrapDelta(ship.y - saucer.y, HEIGHT);
    angle = Math.atan2(dy, dx) + rand(-spread, spread);
  }
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: wrap(saucer.x + cos * saucer.radius, WIDTH),
    y: wrap(saucer.y + sin * saucer.radius * 0.5, HEIGHT),
    vx: cos * SHOT_SPEED,
    vy: sin * SHOT_SPEED,
    life: SHOT_LIFE,
  };
}

/** The siren's pitch now: a slow wail for the big saucer, a fast shriek for the small. */
export function sirenPitch(saucer: Saucer, time: number): number {
  const wobble = Math.sin(time * Math.PI * 2 * (saucer.small ? 8 : 4.5));
  return saucer.small ? 820 + 180 * wobble : 330 + 80 * wobble;
}

export const sirenTone = (saucer: Saucer) =>
  saucer.small
    ? ({ wave: 'square', freq: 820, gain: 0.035 } as const)
    : ({ wave: 'triangle', freq: 330, gain: 0.09 } as const);
