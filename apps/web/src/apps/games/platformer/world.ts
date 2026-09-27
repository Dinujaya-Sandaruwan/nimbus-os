/**
 * A level turned from its ASCII map into a tile grid and the things that
 * move in it: enemies, moving platforms, flags. Tiles are 16 units square.
 */
import type { LevelDef, ThemeId } from './levels';

export const TILE = 16;
export const ROWS = 15;

/** Tile kinds in the grid. */
export const T = {
  EMPTY: 0,
  GROUND: 1,
  HARD: 2,
  BRICK: 3,
  COIN_BLOCK: 4,
  HEART_BLOCK: 5,
  USED: 6,
  ONE_WAY: 7,
  SPIKES: 8,
  LIQUID: 9,
  SPRING: 10,
  COIN: 11,
  GEM: 12,
} as const;

const CHARS: Record<string, number> = {
  '#': T.GROUND,
  X: T.HARD,
  B: T.BRICK,
  '?': T.COIN_BLOCK,
  H: T.HEART_BLOCK,
  '=': T.ONE_WAY,
  '^': T.SPIKES,
  '~': T.LIQUID,
  S: T.SPRING,
  c: T.COIN,
  g: T.GEM,
};

export type EnemyKind = 'walker' | 'hopper' | 'spiky' | 'flyer';

const ENEMIES: Record<string, EnemyKind> = { w: 'walker', h: 'hopper', k: 'spiky', f: 'flyer' };

/** Hitbox sizes; sprites are 16 × 16, feet on the box's bottom. */
export const ENEMY_SIZE: Record<EnemyKind, [number, number]> = {
  walker: [14, 12],
  hopper: [14, 10],
  spiky: [14, 12],
  flyer: [12, 10],
};

export interface EnemySpawn {
  kind: EnemyKind;
  x: number;
  y: number;
}

export interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  dir: 1 | -1;
  /** Asleep until the camera nears; squashed or knocked out when beaten, then gone. */
  state: 'asleep' | 'alive' | 'squashed' | 'knocked' | 'gone';
  /** Animation clock, and the countdown to a hop. */
  t: number;
  timer: number;
  grounded: boolean;
  /** Where a flyer circles. */
  homeX: number;
  homeY: number;
}

export interface Platform {
  x: number;
  y: number;
  w: number;
  homeX: number;
  homeY: number;
  axis: 'x' | 'y';
  /** Travel in units, and where it is along it (0–2π). */
  range: number;
  phase: number;
  dx: number;
  prevX: number;
  prevY: number;
  dy: number;
}

export interface Flag {
  /** Tile the flag stands in. */
  col: number;
  row: number;
  reached: boolean;
}

export const PLATFORM_WIDTH = 3 * TILE;
export const PLATFORM_HEIGHT = 8;
/** How many tiles tall the goal pole stands. */
export const POLE_TILES = 9;
/** How far moving platforms travel, in tiles. */
const RANGE = { x: 5, y: 4 };

export class World {
  readonly cols: number;
  readonly rows = ROWS;
  readonly width: number;
  readonly height = ROWS * TILE;
  readonly theme: ThemeId;
  readonly tiles: Uint8Array;
  readonly spawns: EnemySpawn[] = [];
  readonly platforms: Platform[] = [];
  readonly checkpoints: Flag[] = [];
  readonly goal: Flag = { col: 0, row: 0, reached: false };
  readonly start = { col: 1, row: 11 };
  gems = 0;

  constructor(level: LevelDef) {
    this.theme = level.theme;
    this.cols = Math.max(...level.map.map((row) => row.length));
    this.width = this.cols * TILE;
    this.tiles = new Uint8Array(this.cols * ROWS);
    level.map.forEach((line, row) => {
      for (let col = 0; col < line.length; col++) this.place(line.charAt(col), col, row);
    });
  }

  private place(char: string, col: number, row: number): void {
    const tile = CHARS[char];
    if (tile !== undefined) {
      this.set(col, row, tile);
      if (tile === T.GEM) this.gems++;
      return;
    }
    const kind = ENEMIES[char];
    if (kind) {
      const [w, h] = ENEMY_SIZE[kind];
      this.spawns.push({ kind, x: col * TILE + (TILE - w) / 2, y: (row + 1) * TILE - h });
      return;
    }
    if (char === 'P') Object.assign(this.start, { col, row });
    else if (char === 'K') this.checkpoints.push({ col, row, reached: false });
    else if (char === 'F') Object.assign(this.goal, { col, row });
    else if (char === 'M' || char === 'V') {
      const axis = char === 'M' ? 'x' : 'y';
      const x = col * TILE;
      const y = row * TILE;
      this.platforms.push({
        x,
        y,
        w: PLATFORM_WIDTH,
        homeX: x,
        homeY: y,
        axis,
        range: RANGE[axis] * TILE,
        phase: 0,
        dx: 0,
        prevX: x,
        prevY: y,
        dy: 0,
      });
    }
  }

  /** The tile at a cell; the level's sides are walls, above and below open. */
  at(col: number, row: number): number {
    if (col < 0 || col >= this.cols) return row < 0 ? T.EMPTY : T.HARD;
    if (row < 0 || row >= ROWS) return T.EMPTY;
    return this.tiles[row * this.cols + col] ?? T.EMPTY;
  }

  set(col: number, row: number, tile: number): void {
    if (col < 0 || col >= this.cols || row < 0 || row >= ROWS) return;
    this.tiles[row * this.cols + col] = tile;
  }

  solid(col: number, row: number): boolean {
    return isSolid(this.at(col, row));
  }

  /** Solid, or something that can be stood on from above. */
  floor(col: number, row: number): boolean {
    const tile = this.at(col, row);
    return isSolid(tile) || tile === T.ONE_WAY || tile === T.SPRING;
  }
}

export function isSolid(tile: number): boolean {
  return (
    tile === T.GROUND ||
    tile === T.HARD ||
    tile === T.BRICK ||
    tile === T.COIN_BLOCK ||
    tile === T.HEART_BLOCK ||
    tile === T.USED
  );
}

/** Tiles drawn every frame rather than baked into the cached terrain. */
export function isDynamic(tile: number): boolean {
  return (
    tile === T.BRICK ||
    tile === T.COIN_BLOCK ||
    tile === T.HEART_BLOCK ||
    tile === T.USED ||
    tile === T.SPRING ||
    tile === T.COIN ||
    tile === T.GEM
  );
}
