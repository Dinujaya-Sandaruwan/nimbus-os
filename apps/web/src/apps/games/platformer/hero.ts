/**
 * Puff's movement: running with acceleration and skids, jumps that go
 * higher while the key is held, coyote time and buffered presses, and
 * collision with tiles, one-way floors, springs and moving platforms.
 */
import type { Input } from '../engine';
import { GRAVITY, MAX_FALL } from './actors';
import { PLATFORM_HEIGHT, T, TILE, isSolid, type Platform, type World } from './world';

export const HERO_W = 12;
export const HERO_H = 14;
export const MAX_HEARTS = 3;

// Movement, in units (pixels) and seconds.
export const RUN = 150;
const WALK = 90;
const ACCEL = 620;
const FRICTION = 800;
const SKID = 1400;
const AIR_ACCEL = 420;
const AIR_DRAG = 150;
const JUMP = 280;
const JUMP_RUN_BONUS = 24;
const HOLD_GRAVITY = 560;
const JUMP_CUT = -170;
const SPRING = 390;
const COYOTE = 0.1;
const BUFFER = 0.12;

const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  down: ['ArrowDown', 'KeyS'],
  run: ['ShiftLeft', 'ShiftRight', 'KeyX'],
  jump: ['Space', 'ArrowUp', 'KeyZ', 'KeyW'],
};

export interface Hero {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  /** Seconds left to jump after walking off a ledge, and of a jump pressed early. */
  coyote: number;
  buffer: number;
  /** Rising from a jump (gravity eases while it is held) or a spring. */
  jumping: boolean;
  springing: boolean;
  /** The jump key is down. */
  held: boolean;
  /** Seconds of falling through one-way floors, of lost control, and of safety. */
  drop: number;
  lock: number;
  invulnerable: number;
  hearts: number;
  platform: Platform | null;
  /** Animation: run cycle, seconds standing still, turning around. */
  stride: number;
  idle: number;
  skid: boolean;
  visible: boolean;
}

export function newHero(): Hero {
  return {
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    coyote: 0,
    buffer: 0,
    jumping: false,
    springing: false,
    held: false,
    drop: 0,
    lock: 0,
    invulnerable: 0,
    hearts: MAX_HEARTS,
    platform: null,
    stride: 0,
    idle: 0,
    skid: false,
    visible: true,
  };
}

/** What the hero ran into while moving. */
export interface HeroEvents {
  /** Its head hit the solid tile at (col, row). */
  bump: (col: number, row: number) => void;
  /** It landed on the spring at (col, row) and was thrown up. */
  spring: (col: number, row: number) => void;
}

/**
 * Reads the keys: runs, turns and jumps. Returns 'jump' or 'drop' (down and
 * jump on a one-way floor) when one starts.
 */
export function steer(world: World, hero: Hero, input: Input, dt: number): 'jump' | 'drop' | null {
  const locked = hero.lock > 0;
  hero.lock -= dt;
  hero.invulnerable -= dt;
  hero.drop -= dt;

  const dir = locked ? 0 : input.axis(KEYS.left, KEYS.right);
  const top = input.held(...KEYS.run) ? RUN : WALK;
  hero.skid = false;
  if (hero.grounded) {
    if (dir !== 0 && Math.sign(hero.vx) === -dir && Math.abs(hero.vx) > 40) {
      hero.vx += dir * SKID * dt;
      hero.skid = true;
    } else if (dir !== 0) {
      hero.vx = approach(hero.vx, dir * top, (Math.abs(hero.vx) > top ? FRICTION : ACCEL) * dt);
    } else {
      hero.vx = approach(hero.vx, 0, FRICTION * dt);
    }
  } else if (dir !== 0) {
    if (hero.vx * dir < top) hero.vx = approach(hero.vx, dir * top, AIR_ACCEL * dt);
  } else {
    hero.vx = approach(hero.vx, 0, AIR_DRAG * dt);
  }
  if (dir !== 0) hero.facing = dir > 0 ? 1 : -1;

  // A press counts for a moment before landing, and a moment after leaving a ledge.
  hero.buffer = !locked && input.pressed(...KEYS.jump) ? BUFFER : hero.buffer - dt;
  hero.coyote = hero.grounded ? COYOTE : hero.coyote - dt;
  const held = input.held(...KEYS.jump);
  hero.held = held;
  let start: 'jump' | 'drop' | null = null;
  if (hero.buffer > 0 && hero.coyote > 0) {
    hero.buffer = 0;
    hero.coyote = 0;
    hero.platform = null;
    if (input.held(...KEYS.down) && onLedge(world, hero)) {
      hero.drop = 0.25;
      hero.y += 2;
      start = 'drop';
    } else {
      hero.vy = -(JUMP + (JUMP_RUN_BONUS * Math.abs(hero.vx)) / RUN);
      hero.jumping = true;
      hero.grounded = false;
      start = 'jump';
    }
  }
  if (hero.jumping && !held && hero.vy < JUMP_CUT) hero.vy = JUMP_CUT;
  fall(hero, dt, held);
  return start;
}

/** Gravity, gentler while a jump is held on the way up. */
export function fall(hero: Hero, dt: number, held: boolean): void {
  if (hero.vy >= 0) {
    hero.jumping = false;
    hero.springing = false;
  }
  const easy = hero.vy < 0 && (hero.springing || (hero.jumping && held));
  hero.vy = Math.min(hero.vy + (easy ? HOLD_GRAVITY : GRAVITY) * dt, MAX_FALL);
}

/** Standing on something that can be dropped through. */
function onLedge(world: World, hero: Hero): boolean {
  if (hero.platform) return true;
  const row = Math.floor((hero.y + HERO_H + 1) / TILE);
  const left = Math.floor(hero.x / TILE);
  const right = Math.floor((hero.x + HERO_W - 0.01) / TILE);
  let ledge = false;
  for (let col = left; col <= right; col++) {
    const tile = world.at(col, row);
    if (isSolid(tile) || tile === T.SPRING) return false;
    if (tile === T.ONE_WAY) ledge = true;
  }
  return ledge;
}

/** Whether the hero's feet are in the points of a spike tile. */
export function onSpikes(world: World, hero: Hero): boolean {
  const left = Math.floor((hero.x + 2) / TILE);
  const right = Math.floor((hero.x + HERO_W - 2) / TILE);
  const top = Math.floor(hero.y / TILE);
  const bottom = Math.floor((hero.y + HERO_H - 1) / TILE);
  for (let row = top; row <= bottom; row++) {
    for (let col = left; col <= right; col++) {
      if (world.at(col, row) === T.SPIKES && hero.y + HERO_H > row * TILE + 9) return true;
    }
  }
  return false;
}

/** Moves the hero sideways then up or down, landing, bumping and bouncing. */
export function moveHero(world: World, hero: Hero, dt: number, events: HeroEvents): void {
  if (hero.platform) {
    hero.x += hero.platform.dx;
    hero.y += hero.platform.dy;
  }

  hero.x += hero.vx * dt;
  const top = Math.floor(hero.y / TILE);
  const bottom = Math.floor((hero.y + HERO_H - 0.01) / TILE);
  for (let side = 0; side < 2; side++) {
    const col = Math.floor((side ? hero.x + HERO_W : hero.x) / TILE);
    for (let row = top; row <= bottom; row++) {
      if (!world.solid(col, row)) continue;
      hero.x = side ? col * TILE - HERO_W : (col + 1) * TILE;
      if (side ? hero.vx > 0 : hero.vx < 0) hero.vx = 0;
      break;
    }
  }

  const prevBottom = hero.y + HERO_H;
  hero.y += hero.vy * dt;
  hero.grounded = false;
  hero.platform = null;
  const left = Math.floor(hero.x / TILE);
  const right = Math.floor((hero.x + HERO_W - 0.01) / TILE);
  if (hero.vy >= 0) {
    const row = Math.floor((hero.y + HERO_H) / TILE);
    for (let col = left; col <= right; col++) {
      const tile = world.at(col, row);
      const surface = row * TILE + (tile === T.SPRING ? 4 : 0);
      const from = prevBottom <= surface + 0.01 && hero.y + HERO_H >= surface;
      if (tile === T.SPRING && from) {
        hero.y = surface - HERO_H;
        hero.vy = -(SPRING + (hero.held ? 30 : 0));
        hero.springing = true;
        hero.jumping = false;
        events.spring(col, row);
        return;
      }
      const ledge = tile === T.ONE_WAY && from && hero.drop <= 0;
      if (!isSolid(tile) && !ledge) continue;
      hero.y = surface - HERO_H;
      hero.vy = 0;
      hero.grounded = true;
      break;
    }
    if (!hero.grounded && hero.drop <= 0) landOnPlatform(world, hero, prevBottom);
  } else {
    const row = Math.floor(hero.y / TILE);
    const center = Math.floor((hero.x + HERO_W / 2) / TILE);
    const hit = world.solid(center, row)
      ? center
      : world.solid(left, row)
        ? left
        : world.solid(right, row)
          ? right
          : -1;
    if (hit >= 0) {
      hero.y = (row + 1) * TILE;
      hero.vy = 0;
      hero.jumping = false;
      hero.springing = false;
      events.bump(hit, row);
    }
  }
}

function landOnPlatform(world: World, hero: Hero, prevBottom: number): void {
  const feet = hero.y + HERO_H;
  for (const p of world.platforms) {
    if (hero.x + HERO_W <= p.x || hero.x >= p.x + p.w) continue;
    const above = prevBottom <= p.y + Math.max(0, -p.dy) + 0.5;
    if (!above || feet < p.y || feet > p.y + PLATFORM_HEIGHT) continue;
    hero.y = p.y - HERO_H;
    hero.vy = 0;
    hero.grounded = true;
    hero.platform = p;
    return;
  }
}

/** Glides the moving platforms back and forth. */
export function movePlatforms(world: World, dt: number): void {
  for (const p of world.platforms) {
    p.prevX = p.x;
    p.prevY = p.y;
    p.phase = (p.phase + dt * ((Math.PI * 2) / 4.5)) % (Math.PI * 2);
    const along = ((1 - Math.cos(p.phase)) / 2) * p.range;
    const x = p.axis === 'x' ? p.homeX + along : p.homeX;
    const y = p.axis === 'y' ? p.homeY - along : p.homeY;
    p.dx = x - p.x;
    p.dy = y - p.y;
    p.x = x;
    p.y = y;
  }
}

function approach(value: number, target: number, amount: number): number {
  return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
}
