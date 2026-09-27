/**
 * The chasers: how they wait in the pen, leave it, pick their way round
 * the maze towards a target tile, and hurry home as eyes when eaten.
 *
 * Away from the pen they only choose at the centre of a tile, and never
 * turn back unless the whole pack is told to. Each has its own idea of
 * where to go when chasing:
 * - the hunter heads straight for the Muncher;
 * - the ambusher aims four tiles ahead of it;
 * - the trickster doubles the line from the hunter to two tiles ahead of it;
 * - the wanderer chases from afar but backs off to its corner up close.
 */
import { pick } from '../engine';
import type { ChaserKind } from './levels';
import {
  COLS,
  DOOR_X,
  DOOR_Y,
  HALF,
  PEN_Y,
  TILE,
  TUNNEL_ROW,
  heroCanEnter as isCorridor,
} from './maze';

export type Dir = 0 | 1 | 2 | 3;
export const DX = [1, 0, -1, 0] as const;
export const DY = [0, 1, 0, -1] as const;
export const reverse = (dir: Dir) => ((dir + 2) % 4) as Dir;
/** Ties go to up, then left, then down, then right. */
const PREFERENCE: Dir[] = [3, 2, 1, 0];

/** How far across the tunnel the maze wraps round. */
export const WRAP = (COLS + 1) * TILE;

export type ChaserState = 'pen' | 'leaving' | 'active' | 'eyes' | 'entering';

export class Chaser {
  x = 0;
  y = 0;
  dir: Dir = 2;
  state: ChaserState = 'pen';
  frightened = false;
  /** Pellets eaten while it waited first in line to leave the pen. */
  dots = 0;
  /** The tile it last chose a way out of, so it chooses once per tile. */
  private decided = -1;

  constructor(
    readonly kind: ChaserKind,
    readonly index: number,
    /** Where it waits in the pen. */
    readonly homeX: number,
  ) {}

  /** Back to the start of a life. */
  reset(): void {
    this.frightened = false;
    this.dots = 0;
    this.decided = -1;
    if (this.index === 0) {
      this.place(DOOR_X, DOOR_Y, 'active', 2);
    } else {
      this.place(this.homeX, PEN_Y, 'pen', this.index === 1 ? 1 : 3);
    }
  }

  private place(x: number, y: number, state: ChaserState, dir: Dir): void {
    this.x = x;
    this.y = y;
    this.state = state;
    this.dir = dir;
  }

  get col(): number {
    return Math.floor(this.x / TILE);
  }

  get row(): number {
    return Math.floor(this.y / TILE);
  }

  /** Turns round at once (the pack does on every change of mode). */
  turnBack(): void {
    if (this.state !== 'active') return;
    this.dir = reverse(this.dir);
    this.decided = -1;
  }

  /** Eaten: only the eyes are left, and they head home. */
  eaten(): void {
    this.state = 'eyes';
    this.frightened = false;
    this.decided = -1;
  }

  release(): void {
    if (this.state === 'pen') this.state = 'leaving';
  }

  /**
   * Moves `dist` units. `target` gives the tile to head for when choosing
   * a way at a junction; frightened chasers choose at random.
   */
  move(dist: number, target: () => readonly [number, number]): void {
    switch (this.state) {
      case 'pen':
        // Bob up and down while waiting.
        this.y += DY[this.dir] * dist;
        if (this.y <= PEN_Y - 4) this.dir = 1;
        else if (this.y >= PEN_Y + 4) this.dir = 3;
        return;
      case 'leaving':
        if (this.x !== DOOR_X) {
          // Line up with the door, then slide across to it.
          if (this.y !== PEN_Y) this.approachY(PEN_Y, dist);
          else this.approachX(DOOR_X, dist);
        } else {
          this.approachY(DOOR_Y, dist);
          if (this.y === DOOR_Y) {
            this.state = 'active';
            this.dir = 2;
            this.decided = -1;
          }
        }
        return;
      case 'entering':
        if (this.y !== PEN_Y) this.approachY(PEN_Y, dist);
        else if (this.x !== this.homeX) this.approachX(this.homeX, dist);
        else this.state = 'leaving';
        return;
      case 'eyes': {
        const before = this.x;
        this.advance(dist, target);
        // Through the door as the eyes pass over it.
        if (Math.abs(this.y - DOOR_Y) < 0.5 && (before - DOOR_X) * (this.x - DOOR_X) <= 0) {
          this.x = DOOR_X;
          this.y = DOOR_Y;
          this.dir = 1;
          this.state = 'entering';
        }
        return;
      }
      case 'active':
        this.advance(dist, target);
    }
  }

  private approachX(to: number, dist: number): void {
    this.dir = to < this.x ? 2 : 0;
    this.x = Math.abs(to - this.x) <= dist ? to : this.x + Math.sign(to - this.x) * dist;
  }

  private approachY(to: number, dist: number): void {
    this.dir = to < this.y ? 3 : 1;
    this.y = Math.abs(to - this.y) <= dist ? to : this.y + Math.sign(to - this.y) * dist;
  }

  /**
   * Along the corridors, choosing a new way on reaching each tile's centre.
   * A step is always under half a tile, so no centre is skipped.
   */
  private advance(dist: number, target: () => readonly [number, number]): void {
    let left = dist;
    for (let guard = 0; left > 1e-6 && guard < 3; guard++) {
      const col = this.col;
      const row = this.row;
      const cx = col * TILE + HALF;
      const cy = row * TILE + HALF;
      const ahead =
        DX[this.dir] !== 0 ? (cx - this.x) * DX[this.dir] : (cy - this.y) * DY[this.dir];
      const key = row * (COLS + 2) + col + 1;
      if (ahead >= 0 && ahead <= left && this.decided !== key) {
        left -= ahead;
        this.x = cx;
        this.y = cy;
        this.decided = key;
        this.choose(col, row, target);
      } else {
        this.x += DX[this.dir] * left;
        this.y += DY[this.dir] * left;
        left = 0;
      }
    }
    if (this.row === TUNNEL_ROW) {
      if (this.x < -HALF) this.x += WRAP;
      else if (this.x >= COLS * TILE + HALF) this.x -= WRAP;
    }
  }

  private choose(col: number, row: number, target: () => readonly [number, number]): void {
    const back = reverse(this.dir);
    const options = PREFERENCE.filter(
      (dir) => dir !== back && isCorridor(col + DX[dir], row + DY[dir]),
    );
    if (options.length === 0) {
      this.dir = back;
      return;
    }
    if (this.frightened) {
      this.dir = pick(options);
      return;
    }
    const [tx, ty] = target();
    let best = Infinity;
    for (const dir of options) {
      const dx = col + DX[dir] - tx;
      const dy = row + DY[dir] - ty;
      const distance = dx * dx + dy * dy;
      if (distance < best) {
        best = distance;
        this.dir = dir;
      }
    }
  }
}
