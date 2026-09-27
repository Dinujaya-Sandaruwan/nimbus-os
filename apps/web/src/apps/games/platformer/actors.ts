/**
 * Things that move through the tiles on their own: enemies and the items
 * that pop out of blocks. They fall, land on floors (one-way platforms
 * too, from above) and stop at walls.
 */
import { ENEMY_SIZE, T, TILE, isSolid, type Enemy, type EnemySpawn, type World } from './world';

export const GRAVITY = 1400;
export const MAX_FALL = 380;

/** Something with a box that moves. */
export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  grounded: boolean;
}

export interface Item extends Body {
  kind: 'heart' | 'coin';
  /** Seconds since it appeared, and where it started. */
  t: number;
  startY: number;
  done: boolean;
}

/** Whether a tile stops something walking into it. */
function blocks(tile: number, spikes: boolean): boolean {
  return isSolid(tile) || (spikes && tile === T.SPIKES);
}

/**
 * Moves a body through the tiles, sideways then up or down. Returns whether
 * it walked into a wall. `spikes` makes spike tiles walls, for enemies.
 */
export function moveBody(world: World, b: Body, dt: number, spikes = false): boolean {
  let wall = false;
  b.x += b.vx * dt;
  const top = Math.floor(b.y / TILE);
  const bottom = Math.floor((b.y + b.h - 0.01) / TILE);
  if (b.vx !== 0) {
    const col = Math.floor((b.vx > 0 ? b.x + b.w : b.x) / TILE);
    for (let row = top; row <= bottom; row++) {
      if (!blocks(world.at(col, row), spikes)) continue;
      b.x = b.vx > 0 ? col * TILE - b.w : (col + 1) * TILE;
      wall = true;
      break;
    }
  }

  const prevBottom = b.y + b.h;
  b.y += b.vy * dt;
  b.grounded = false;
  const left = Math.floor(b.x / TILE);
  const right = Math.floor((b.x + b.w - 0.01) / TILE);
  if (b.vy > 0) {
    const row = Math.floor((b.y + b.h) / TILE);
    for (let col = left; col <= right; col++) {
      const tile = world.at(col, row);
      const ledge = (tile === T.ONE_WAY || tile === T.SPRING) && prevBottom <= row * TILE + 0.01;
      if (!isSolid(tile) && !ledge) continue;
      b.y = row * TILE - b.h;
      b.vy = 0;
      b.grounded = true;
      break;
    }
  } else if (b.vy < 0) {
    const row = Math.floor(b.y / TILE);
    for (let col = left; col <= right; col++) {
      if (!world.solid(col, row)) continue;
      b.y = (row + 1) * TILE;
      b.vy = 0;
      break;
    }
  }
  return wall;
}

export function spawnEnemy({ kind, x, y }: EnemySpawn): Enemy {
  const [w, h] = ENEMY_SIZE[kind];
  return {
    kind,
    x,
    y,
    w,
    h,
    vx: 0,
    vy: 0,
    dir: -1,
    state: 'asleep',
    t: 0,
    timer: 0.9,
    grounded: false,
    homeX: x,
    homeY: kind === 'flyer' ? y - 6 : y,
  };
}

const SPEED = { walker: 30, spiky: 22 };

/** Moves an enemy for one step. `left`–`right` is what the camera sees. */
export function updateEnemy(
  world: World,
  e: Enemy,
  dt: number,
  heroX: number,
  left: number,
  right: number,
): void {
  if (e.state === 'gone') return;
  if (e.state === 'asleep') {
    if (e.x > right + 32 || e.x + e.w < left - 32) return;
    e.state = 'alive';
  }
  if (e.state === 'squashed') {
    e.timer -= dt;
    if (e.timer <= 0) e.state = 'gone';
    return;
  }
  if (e.state === 'knocked') {
    e.vy = Math.min(e.vy + GRAVITY * 0.7 * dt, MAX_FALL);
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.y > world.height + 32) e.state = 'gone';
    return;
  }

  e.t += dt;
  if (e.kind === 'flyer') {
    e.x = e.homeX + Math.sin(e.t * 0.9) * 40;
    e.y = e.homeY + Math.sin(e.t * 2.6) * 10;
    e.dir = Math.cos(e.t * 0.9) >= 0 ? 1 : -1;
    return;
  }
  if (e.kind === 'hopper') {
    if (e.grounded) {
      e.vx = 0;
      e.dir = heroX < e.x + e.w / 2 ? -1 : 1;
      e.timer -= dt;
      if (e.timer <= 0) {
        e.vy = -260;
        e.vx = 50 * e.dir;
        e.timer = 1.4;
      }
    }
  } else {
    e.vx = e.dir * SPEED[e.kind];
  }

  e.vy = Math.min(e.vy + GRAVITY * dt, MAX_FALL);
  if (moveBody(world, e, dt, true)) {
    e.dir = e.dir === 1 ? -1 : 1;
    e.vx = -e.vx;
  } else if (e.grounded && e.kind !== 'hopper') {
    // Walkers turn back at the edge of a drop.
    const ahead = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
    if (!world.floor(Math.floor(ahead / TILE), Math.floor((e.y + e.h + 1) / TILE))) {
      e.dir = e.dir === 1 ? -1 : 1;
    }
  }
  if (e.y > world.height + 16) e.state = 'gone';
}

/** An item rising out of the block at (col, row). */
export function spawnItem(kind: Item['kind'], col: number, row: number): Item {
  const w = kind === 'heart' ? 10 : 8;
  const x = col * TILE + (TILE - w) / 2;
  const y = kind === 'heart' ? row * TILE : (row - 1) * TILE;
  return {
    kind,
    x,
    y,
    w,
    h: kind === 'heart' ? 9 : 12,
    vx: 0,
    vy: kind === 'coin' ? -240 : 0,
    grounded: false,
    t: 0,
    startY: y,
    done: false,
  };
}

export function updateItem(world: World, item: Item, dt: number): void {
  item.t += dt;
  if (item.kind === 'coin') {
    // A coin jumps out of its block and is gone.
    item.vy += 900 * dt;
    item.y += item.vy * dt;
    if (item.t > 0.5) item.done = true;
    return;
  }
  if (item.t < 0.5) {
    item.y = item.startY - (item.t / 0.5) * (item.h + 1);
    return;
  }
  if (item.vx === 0) item.vx = 45;
  item.vy = Math.min(item.vy + GRAVITY * dt, MAX_FALL);
  if (moveBody(world, item, dt)) item.vx = -item.vx;
  if (item.y > world.height + 16) item.done = true;
}
