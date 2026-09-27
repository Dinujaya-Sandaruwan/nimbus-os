/**
 * Block Drop: steer falling four-block pieces into the well and complete
 * rows to clear them. Handling follows the modern rules: a bag of seven,
 * wall kicks, hold, a ghost, delayed auto-shift, lock delay with move
 * resets, T-spins, back-to-backs, combos and perfect clears.
 */
import {
  FloatingText,
  Particles,
  Signal,
  type CanvasGame,
  type GameSound,
  type Input,
} from '../engine';
import { Board, COLS, HIDDEN, ROWS, VISIBLE } from './board';
import {
  Bag,
  PALETTES,
  T_CORNERS,
  T_FRONT,
  boxSize,
  cellsOf,
  kicksFor,
  type Kind,
  type Rotation,
} from './pieces';
import { HEIGHT, Renderer, WIDTH, WELL_X, WELL_Y, CELL } from './render';

export type Status = 'ready' | 'playing' | 'paused' | 'over';
export type Spin = 'none' | 'mini' | 'full';

export interface Piece {
  kind: Kind;
  rotation: Rotation;
  x: number;
  y: number;
}

/** Delayed auto-shift: how long Left or Right is held before it repeats, and how fast. */
const DAS = 0.167;
const ARR = 0.033;
/** Seconds a piece may rest on something before it locks, and moves that restart that. */
const LOCK_DELAY = 0.5;
const MAX_RESETS = 15;
/** Soft drop falls this many times faster than gravity. */
const SOFT_FACTOR = 20;
/** Line clear: the rows flash, then burst and the stack falls. */
const FLASH_TIME = 0.18;
const FALL_TIME = 0.16;
/** Seconds for the stack to grey out at the end, and to linger after. */
const GREY_TIME = 1;
const END_TIME = 1.4;
const NEXT_COUNT = 5;

const LINE_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'QUAD'];
const LINE_POINTS = [0, 100, 300, 500, 800];
const SPIN_POINTS = [400, 800, 1200, 1600];
const MINI_POINTS = [100, 200, 400];
const PERFECT_POINTS = [0, 800, 1200, 1800, 2000];

/** Seconds per row at a level: the usual speed curve, fastest from level 20. */
export function gravity(level: number): number {
  const l = Math.min(20, level) - 1;
  return Math.pow(0.8 - l * 0.007, l);
}

export class BlockDropGame implements CanvasGame {
  readonly width = WIDTH;
  readonly height = HEIGHT;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly level = new Signal(1);
  readonly lines = new Signal(0);

  // What the renderer reads.
  readonly board = new Board();
  piece: Piece | null = null;
  hold: Kind | null = null;
  holdUsed = false;
  next: Kind[] = [];
  showGhost = true;
  /** Seconds played, and pieces dropped. */
  elapsed = 0;
  pieces = 0;
  combo = -1;
  backToBack = false;
  /** How near the resting piece is to locking, 0–1. */
  lockProgress = 0;
  /** The rows being cleared and how far along that is. */
  clearing: { rows: number[]; t: number; burst: boolean } | null = null;
  /** After a clear, how many rows each row fell, and how far through the fall. */
  readonly drop = new Int8Array(ROWS);
  settle = 1;
  /** Blocks just locked, flashing briefly. */
  flash: { cells: { x: number; y: number }[]; t: number } | null = null;
  /** The streak a hard drop leaves. */
  trail: { columns: number[]; top: number; bottom: number; kind: Kind; t: number } | null = null;
  /** How far the well is knocked down by a hard drop. */
  bump = 0;
  /** Seconds since the stack topped out, or -1 while playing. */
  ending = -1;

  readonly particles = new Particles({ gravity: 900, drag: 1.4, max: 700 });
  readonly callouts = new FloatingText('900 21px system-ui, sans-serif', 1.3);
  readonly points = new FloatingText('800 15px system-ui, sans-serif', 1);

  private readonly bag = new Bag();
  private readonly renderer = new Renderer();
  private fall = 0;
  private lockTimer = 0;
  private resets = 0;
  private lowest = 0;
  private lastRotated = false;
  private lastKick = 0;
  private shiftDir = 0;
  private das = 0;
  private arr = 0;

  constructor(private readonly sound: GameSound) {
    this.reset();
  }

  start(): void {
    this.reset();
    this.status.set('playing');
    this.spawn();
  }

  pause(): void {
    if (this.status.value === 'playing') this.status.set('paused');
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  private reset(): void {
    this.board.clear();
    this.bag.reset();
    this.piece = null;
    this.hold = null;
    this.holdUsed = false;
    this.next = this.bag.peek(NEXT_COUNT);
    this.elapsed = 0;
    this.pieces = 0;
    this.combo = -1;
    this.backToBack = false;
    this.clearing = null;
    this.drop.fill(0);
    this.settle = 1;
    this.flash = null;
    this.trail = null;
    this.bump = 0;
    this.ending = -1;
    this.lockProgress = 0;
    this.shiftDir = 0;
    this.particles.clear();
    this.callouts.clear();
    this.points.clear();
    this.score.set(0);
    this.level.set(1);
    this.lines.set(0);
  }

  update(dt: number, input: Input): void {
    this.animate(dt);
    if (this.status.value !== 'playing') return;

    if (this.ending >= 0) {
      this.ending += dt;
      if (this.ending >= END_TIME) this.status.set('over');
      return;
    }
    this.elapsed += dt;

    // Hold and rotation come before shifting, so a piece that just
    // appeared can turn before it moves.
    if (this.piece && !this.clearing) {
      if (input.pressed('KeyC', 'ShiftLeft', 'ShiftRight')) this.swapHold();
      if (input.pressed('ArrowUp', 'KeyX')) this.rotate(1);
      if (input.pressed('KeyZ', 'KeyQ')) this.rotate(-1);
    }
    // Auto-shift charges even between pieces, as players expect.
    this.shift(dt, input);

    if (this.clearing) {
      this.advanceClear(dt);
      return;
    }
    if (!this.piece) return;

    if (input.pressed('Space')) {
      this.hardDrop();
      return;
    }
    this.applyGravity(dt, input.held('ArrowDown', 'KeyS'));
  }

  private animate(dt: number): void {
    this.particles.update(dt);
    this.callouts.update(dt);
    this.points.update(dt);
    this.bump *= Math.exp(-16 * dt);
    if (this.flash) {
      this.flash.t += dt;
      if (this.flash.t > 0.2) this.flash = null;
    }
    if (this.trail) {
      this.trail.t += dt;
      if (this.trail.t > 0.3) this.trail = null;
    }
  }

  // Moving --------------------------------------------------------------

  private shift(dt: number, input: Input): void {
    const left = input.held('ArrowLeft', 'KeyA');
    const right = input.held('ArrowRight', 'KeyD');
    if (input.pressed('ArrowLeft', 'KeyA')) this.startShift(-1);
    if (input.pressed('ArrowRight', 'KeyD')) this.startShift(1);
    // Letting go hands over to the other direction if that's still held.
    if ((this.shiftDir === -1 && !left) || (this.shiftDir === 1 && !right)) {
      this.shiftDir = left ? -1 : right ? 1 : 0;
      this.das = 0;
      this.arr = 0;
    }
    if (this.shiftDir === 0) return;

    const before = this.das;
    this.das += dt;
    if (this.das < DAS) return;
    if (before < DAS) {
      this.move(this.shiftDir);
      this.arr = 0;
      return;
    }
    this.arr += dt;
    while (this.arr >= ARR) {
      this.arr -= ARR;
      if (!this.move(this.shiftDir)) {
        this.arr = 0;
        break;
      }
    }
  }

  private startShift(dir: number): void {
    this.shiftDir = dir;
    this.das = 0;
    this.arr = 0;
    if (!this.clearing) this.move(dir);
  }

  private move(dx: number): boolean {
    const piece = this.piece;
    if (!piece || this.clearing) return false;
    if (!this.board.fits(piece.kind, piece.rotation, piece.x + dx, piece.y)) return false;
    piece.x += dx;
    this.lastRotated = false;
    this.moved();
    this.sound.play({ wave: 'square', freq: 1400, dur: 0.018, gain: 0.04, pan: this.pan() });
    return true;
  }

  private rotate(dir: 1 | -1): void {
    const piece = this.piece;
    if (!piece || piece.kind === 'O') return;
    const to = ((piece.rotation + dir + 4) % 4) as Rotation;
    const kicks = kicksFor(piece.kind, piece.rotation, to);
    for (let i = 0; i < kicks.length; i++) {
      const kick = kicks[i];
      if (!kick) continue;
      if (!this.board.fits(piece.kind, to, piece.x + kick.x, piece.y + kick.y)) continue;
      piece.rotation = to;
      piece.x += kick.x;
      piece.y += kick.y;
      this.lastRotated = true;
      this.lastKick = i;
      this.moved();
      this.sound.play({
        wave: 'triangle',
        freq: dir === 1 ? 620 : 560,
        to: dir === 1 ? 940 : 820,
        dur: 0.05,
        gain: 0.12,
        pan: this.pan(),
      });
      return;
    }
  }

  /** A move or turn on the ground gives the piece more time, up to a limit. */
  private moved(): void {
    const piece = this.piece;
    if (!piece) return;
    if (!this.board.fits(piece.kind, piece.rotation, piece.x, piece.y + 1) || this.lockTimer > 0) {
      if (this.resets < MAX_RESETS) this.lockTimer = 0;
      this.resets++;
    }
  }

  private applyGravity(dt: number, soft: boolean): void {
    const piece = this.piece;
    if (!piece) return;
    const normal = gravity(this.level.value);
    const interval = soft ? normal / SOFT_FACTOR : normal;
    this.fall += dt;
    let softRows = 0;
    while (this.fall >= interval) {
      if (!this.board.fits(piece.kind, piece.rotation, piece.x, piece.y + 1)) {
        this.fall = 0;
        break;
      }
      this.fall -= interval;
      piece.y++;
      this.lastRotated = false;
      if (soft) softRows++;
    }
    if (softRows > 0) this.score.set(this.score.value + softRows);
    // Reaching a new low gives back the moves spent resetting the lock.
    if (piece.y > this.lowest) {
      this.lowest = piece.y;
      this.resets = 0;
    }

    const grounded = !this.board.fits(piece.kind, piece.rotation, piece.x, piece.y + 1);
    if (!grounded) {
      this.lockTimer = 0;
      this.lockProgress = 0;
      return;
    }
    this.lockTimer += dt;
    this.lockProgress = Math.min(1, this.lockTimer / LOCK_DELAY);
    if (this.lockTimer >= LOCK_DELAY || this.resets >= MAX_RESETS) {
      this.sound.play([
        { wave: 'triangle', freq: 200, to: 90, dur: 0.09, gain: 0.22, pan: this.pan() },
        { wave: 'noise', freq: 700, dur: 0.05, gain: 0.08 },
      ]);
      this.lock();
    }
  }

  setGhost(show: boolean): void {
    this.showGhost = show;
  }

  /** Where the piece would land. */
  landingY(piece: Piece): number {
    let y = piece.y;
    while (this.board.fits(piece.kind, piece.rotation, piece.x, y + 1)) y++;
    return y;
  }

  private hardDrop(): void {
    const piece = this.piece;
    if (!piece) return;
    const landing = this.landingY(piece);
    const distance = landing - piece.y;
    if (distance > 0) {
      const columns = [...new Set(cellsOf(piece.kind, piece.rotation).map((c) => piece.x + c.x))];
      const cells = cellsOf(piece.kind, piece.rotation);
      const lead = Math.min(...cells.map((c) => c.y));
      this.trail = {
        columns,
        top: piece.y + lead,
        bottom: landing + lead,
        kind: piece.kind,
        t: 0,
      };
      this.lastRotated = false;
    }
    piece.y = landing;
    this.score.set(this.score.value + distance * 2);
    this.bump = 3 + Math.min(4, distance * 0.25);
    this.sound.play([
      { wave: 'noise', freq: 1400, to: 200, dur: 0.12, gain: 0.26 },
      { wave: 'sine', freq: 150, to: 45, dur: 0.16, gain: 0.4, pan: this.pan() },
    ]);
    this.lock();
  }

  private swapHold(): void {
    const piece = this.piece;
    if (!piece || this.holdUsed) return;
    const held = this.hold;
    this.hold = piece.kind;
    this.holdUsed = true;
    this.sound.play([
      { wave: 'triangle', freq: 440, to: 660, dur: 0.06, gain: 0.12 },
      { wave: 'triangle', freq: 660, to: 880, at: 0.05, dur: 0.06, gain: 0.1 },
    ]);
    this.spawn(held ?? undefined);
  }

  // Pieces coming and going -------------------------------------------------

  private spawn(kind?: Kind): void {
    const next = kind ?? this.bag.next();
    this.next = this.bag.peek(NEXT_COUNT);
    // Pieces appear in the top two rows, one higher if that's taken.
    const x = Math.floor((COLS - boxSize(next)) / 2);
    let y = next === 'I' ? HIDDEN - 1 : HIDDEN;
    if (!this.board.fits(next, 0, x, y)) y--;
    this.piece = { kind: next, rotation: 0, x, y };
    this.fall = 0;
    this.lockTimer = 0;
    this.lockProgress = 0;
    this.resets = 0;
    this.lowest = y;
    this.lastRotated = false;
    if (!this.board.fits(next, 0, x, y)) this.topOut();
  }

  private lock(): void {
    const piece = this.piece;
    if (!piece) return;
    const spin = this.spin(piece);
    const cells = cellsOf(piece.kind, piece.rotation);
    this.board.place(piece.kind, piece.rotation, piece.x, piece.y);
    this.flash = { cells: cells.map((c) => ({ x: piece.x + c.x, y: piece.y + c.y })), t: 0 };
    this.piece = null;
    this.holdUsed = false;
    this.lockProgress = 0;
    this.pieces++;

    // A piece that settles wholly above the well ends the game.
    if (cells.every((c) => piece.y + c.y < HIDDEN)) {
      this.topOut();
      return;
    }

    const rows = this.board.fullRows();
    this.award(rows, spin, piece);
    if (rows.length > 0) {
      this.clearing = { rows, t: 0, burst: false };
      return;
    }
    this.spawn();
  }

  /** The 3-corner rule: a T turned into a spot with three corners filled. */
  private spin(piece: Piece): Spin {
    if (piece.kind !== 'T' || !this.lastRotated) return 'none';
    const filled = T_CORNERS.filter((c) => this.board.solid(piece.x + c.x, piece.y + c.y));
    if (filled.length < 3) return 'none';
    const front = T_FRONT[piece.rotation].every((c) =>
      this.board.solid(piece.x + c.x, piece.y + c.y),
    );
    // The last, longest kick always counts as a full spin.
    return front || this.lastKick === 4 ? 'full' : 'mini';
  }

  private award(rows: number[], spin: Spin, piece: Piece): void {
    const count = rows.length;
    const level = this.level.value;
    const y = WELL_Y + ((rows.length ? (rows[0] ?? 0) : piece.y) - HIDDEN + 0.5) * CELL;
    const cx = WELL_X + (COLS * CELL) / 2;

    let base: number;
    let name: string;
    if (spin === 'full') {
      base = SPIN_POINTS[count] ?? 1600;
      name = count ? `T-SPIN ${LINE_NAMES[count] ?? ''}` : 'T-SPIN';
    } else if (spin === 'mini') {
      base = MINI_POINTS[count] ?? 400;
      name = count ? `MINI T-SPIN ${LINE_NAMES[count] ?? ''}` : 'MINI T-SPIN';
    } else {
      base = LINE_POINTS[count] ?? 800;
      name = count >= 2 ? (LINE_NAMES[count] ?? '') : '';
    }

    if (count === 0) {
      this.combo = -1;
      if (spin !== 'none') {
        this.addPoints(base * level, cx, y, name);
        this.spinSound(0);
      }
      return;
    }

    const difficult = count === 4 || spin !== 'none';
    const chain = difficult && this.backToBack;
    if (chain) base *= 1.5;
    this.backToBack = difficult;
    this.combo++;
    let points = Math.floor(base * level);
    if (this.combo > 0) points += 50 * this.combo * level;
    const perfect = this.board.emptyWithout(rows);
    if (perfect) points += (count === 4 && chain ? 3200 : (PERFECT_POINTS[count] ?? 0)) * level;

    const calls = [name, chain ? 'BACK-TO-BACK' : '', this.combo > 0 ? `COMBO ×${this.combo}` : ''];
    if (perfect) calls.unshift('PERFECT CLEAR');
    this.addPoints(points, cx, y, ...calls.filter(Boolean));

    if (spin !== 'none') this.spinSound(count);
    else this.clearSound(count, perfect);

    const lines = this.lines.value + count;
    this.lines.set(lines);
    const next = 1 + Math.floor(lines / 10);
    if (next > level) {
      this.level.set(next);
      this.callouts.add(cx, WELL_Y + 90, `LEVEL ${next}`, '#ffe27a');
      this.sound.play(
        [523, 659, 784, 1047, 1319].map((freq, i) => ({
          wave: 'square' as const,
          freq,
          at: 0.25 + i * 0.07,
          dur: 0.1,
          gain: 0.1,
        })),
      );
    }
  }

  private addPoints(points: number, x: number, y: number, ...calls: string[]): void {
    this.score.set(this.score.value + points);
    calls.forEach((call, i) => {
      const color = call.includes('T-SPIN')
        ? '#e2b5ff'
        : call === 'PERFECT CLEAR'
          ? '#7dfcff'
          : call.startsWith('COMBO')
            ? '#ffd27a'
            : '#ffffff';
      this.callouts.add(x, y - 30 - i * 24, call, color);
    });
    this.points.add(x, y, `+${points.toLocaleString()}`, '#fff6c2');
  }

  private advanceClear(dt: number): void {
    const clearing = this.clearing;
    if (!clearing) return;
    clearing.t += dt;
    if (!clearing.burst && clearing.t >= FLASH_TIME) {
      clearing.burst = true;
      this.burstRows(clearing.rows);
      this.board.collapse(clearing.rows, this.drop);
      this.settle = 0;
    }
    if (clearing.burst) this.settle = Math.min(1, (clearing.t - FLASH_TIME) / FALL_TIME);
    if (clearing.t >= FLASH_TIME + FALL_TIME) {
      this.clearing = null;
      this.settle = 1;
      this.spawn();
    }
  }

  private burstRows(rows: number[]): void {
    const quad = rows.length >= 4;
    for (const row of rows) {
      for (let x = 0; x < COLS; x++) {
        const kind = this.board.get(x, row);
        if (!kind) continue;
        const palette = PALETTES[kind];
        this.particles.burst(WELL_X + (x + 0.5) * CELL, WELL_Y + (row - HIDDEN + 0.5) * CELL, {
          count: quad ? 6 : 4,
          speed: [80, quad ? 380 : 280],
          color: [palette.light, palette.face, '#ffffff'],
          size: [2, 5],
          life: [0.35, 0.9],
          angle: -Math.PI / 2,
          spread: Math.PI * 1.6,
        });
      }
    }
  }

  private topOut(): void {
    this.piece = null;
    this.clearing = null;
    this.ending = 0;
    this.sound.play([
      { wave: 'sawtooth', freq: 392, to: 98, dur: 0.9, gain: 0.16 },
      { wave: 'square', freq: 294, to: 73, at: 0.1, dur: 0.9, gain: 0.1 },
      { wave: 'noise', freq: 900, to: 120, dur: 0.6, gain: 0.12 },
    ]);
  }

  /** Rows greyed out so far at the end, counted up from the bottom. */
  greyRows(): number {
    if (this.status.value === 'over') return VISIBLE;
    if (this.ending < 0) return 0;
    return Math.min(VISIBLE, Math.floor((this.ending / GREY_TIME) * VISIBLE));
  }

  // Sound ---------------------------------------------------------------------

  /** Stereo position of the falling piece. */
  private pan(): number {
    const piece = this.piece;
    if (!piece) return 0;
    return ((piece.x + boxSize(piece.kind) / 2) / COLS - 0.5) * 0.8;
  }

  private clearSound(count: number, perfect: boolean): void {
    const notes = [0, 4, 7, 12, 16, 19].slice(0, count + 1 + (perfect ? 2 : 0));
    const root = 440 * Math.pow(2, (count - 1) / 12);
    const wave: OscillatorType = count === 4 ? 'square' : 'triangle';
    this.sound.play([
      { wave: 'noise', freq: 4000, to: 600, dur: 0.18 + count * 0.05, gain: 0.08 + count * 0.02 },
      ...notes.map((step, i) => ({
        wave,
        freq: root * Math.pow(2, step / 12),
        at: i * 0.05,
        dur: 0.14,
        gain: 0.1 + count * 0.015,
      })),
    ]);
  }

  private spinSound(count: number): void {
    this.sound.play([
      { wave: 'sawtooth', freq: 300, to: 1200, dur: 0.18, gain: 0.08 },
      ...[0, 3, 7, 10, 14].slice(0, count + 2).map((step, i) => ({
        wave: 'square' as const,
        freq: 523 * Math.pow(2, step / 12),
        at: 0.1 + i * 0.05,
        dur: 0.12,
        gain: 0.09,
      })),
    ]);
  }

  render(ctx: CanvasRenderingContext2D): void {
    this.renderer.draw(ctx, this);
  }
}
