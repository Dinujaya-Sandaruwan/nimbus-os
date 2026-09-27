/**
 * Minesweeper: open every cell without a mine, reading the numbers for how
 * many mines touch each one. The game reacts to clicks as they come; its
 * loop only runs while something is animating (the reveal ripple, a flag
 * dropping in, explosions), so an idle board costs nothing.
 */
import {
  Layer,
  Particles,
  Shake,
  Signal,
  type CanvasGame,
  type GameSound,
  type Tone,
} from '../engine';
import { DROP, EDGE, LONG_PRESS, POP } from './constants';
import { Board, FLAG, LEVELS, QUESTION, type Difficulty } from './board';
import { EventInput, type BoardEvents } from './input';
import { paintBackdrop, renderField } from './render';
import { CELL, SpriteAtlas } from './sprites';

export type Status = 'ready' | 'playing' | 'paused' | 'won' | 'lost';
export type Mood = 'smile' | 'worried' | 'cool' | 'dead';

/** Seconds after clearing before the result shows. */
const FINALE = 1.5;
/** A time far in the past, for cells with nothing to animate. */
const LONG_AGO = -1e9;

export interface Press {
  cell: number;
  button: number;
  start: number;
  /** A long press already flagged the cell; letting go does nothing. */
  consumed: boolean;
}

export interface MinesweeperOptions {
  difficulty: Difficulty;
  sound: GameSound;
}

export class MinesweeperGame implements CanvasGame, BoardEvents {
  readonly width: number;
  readonly height: number;
  readonly difficulty: Difficulty;

  readonly status = new Signal<Status>('ready');
  readonly mood = new Signal<Mood>('smile');
  readonly minesLeft = new Signal(0);
  readonly seconds = new Signal(0);
  /** Whether the loop needs to run. */
  readonly animating = new Signal(false);
  /** Changes whenever the board looks different, to redraw a stopped canvas. */
  readonly version = new Signal(0);
  /** The end-of-game animation is over. */
  readonly finished = new Signal(false);
  readonly input = new EventInput(this);
  /** Seconds the last cleared board took, to a tenth. */
  finalTime = 0;

  board: Board;
  time = 0;
  /** When each cell's tile pops off, its flag lands, its mine goes off. */
  revealAt: Float32Array;
  markAt: Float32Array;
  boomAt: Float32Array;
  hitCell = -1;
  hover = -1;
  cursor = -1;
  /** The cursor was last moved with the keys, so it is shown. */
  keyboard = false;
  press: Press | null = null;
  /** Cells drawn pushed in under the pointer. */
  pressed: Uint8Array;
  winAt = LONG_AGO;
  lostAt = LONG_AGO;

  readonly atlas = new SpriteAtlas();
  readonly backdrop: Layer;
  readonly particles = new Particles({ gravity: 320, drag: 1.6, max: 900 });
  readonly confetti = new Particles({ gravity: 180, drag: 1.1, max: 400 });
  readonly shake = new Shake();

  private questions = false;
  private animEnd = 0;
  private startedAt = 0;
  private elapsedBefore = 0;
  /** Mines still to go off in a lost game, in order. */
  private chain: number[] = [];
  private chainNext = 0;

  constructor(private readonly options: MinesweeperOptions) {
    this.difficulty = options.difficulty;
    const level = LEVELS[options.difficulty];
    this.width = level.cols * CELL + EDGE * 2;
    this.height = level.rows * CELL + EDGE * 2;
    this.board = new Board(level);
    this.revealAt = new Float32Array(this.board.size);
    this.markAt = new Float32Array(this.board.size);
    this.boomAt = new Float32Array(this.board.size);
    this.pressed = new Uint8Array(this.board.size);
    this.backdrop = new Layer(this.width, this.height, (ctx) =>
      paintBackdrop(ctx, this.width, this.height, level.cols, level.rows),
    );
    this.reset();
  }

  get cols(): number {
    return this.board.cols;
  }

  get rows(): number {
    return this.board.rows;
  }

  /** Clicks and keys reach the board. */
  get interactive(): boolean {
    const status = this.status.value;
    return status === 'ready' || status === 'playing';
  }

  /** Starts over with a fresh board of the same size. */
  start(): void {
    this.reset();
    this.status.set('ready');
    this.bump();
  }

  pause(): void {
    if (this.status.value !== 'playing') return;
    this.elapsedBefore = this.elapsed();
    this.press = null;
    this.updatePress();
    this.status.set('paused');
    this.bump();
  }

  resume(): void {
    if (this.status.value !== 'paused') return;
    this.startedAt = performance.now();
    this.status.set('playing');
    this.bump();
  }

  setQuestions(on: boolean): void {
    this.questions = on;
  }

  /** Brings the clock display up to date; the app calls it a few times a second. */
  tick = (): void => {
    if (this.status.value === 'playing')
      this.seconds.set(Math.min(999, Math.floor(this.elapsed())));
  };

  private elapsed(): number {
    if (this.status.value !== 'playing') return this.elapsedBefore;
    return this.elapsedBefore + (performance.now() - this.startedAt) / 1000;
  }

  private reset(): void {
    this.board = new Board(LEVELS[this.difficulty]);
    this.revealAt.fill(LONG_AGO);
    this.markAt.fill(LONG_AGO);
    this.boomAt.fill(Infinity);
    this.pressed.fill(0);
    this.hitCell = -1;
    this.press = null;
    this.keyboard = false;
    this.winAt = LONG_AGO;
    this.lostAt = LONG_AGO;
    this.chain = [];
    this.chainNext = 0;
    this.elapsedBefore = 0;
    this.finalTime = 0;
    this.particles.clear();
    this.confetti.clear();
    this.shake.reset();
    this.seconds.set(0);
    this.minesLeft.set(this.board.mines);
    this.finished.set(false);
    this.mood.set('smile');
  }

  // Pointer and keys --------------------------------------------------------

  cellAt(x: number, y: number): number {
    const cx = Math.floor((x - EDGE) / CELL);
    const cy = Math.floor((y - EDGE) / CELL);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return -1;
    return cy * this.cols + cx;
  }

  pointerDown(x: number, y: number, button: number): void {
    if (!this.interactive) return;
    const cell = this.cellAt(x, y);
    this.keyboard = false;
    if (cell >= 0) this.cursor = cell;
    if (button === 2) {
      if (cell >= 0) this.mark(cell);
      return;
    }
    this.press = { cell, button, start: this.time, consumed: false };
    this.updatePress();
    // Keep the loop going for the long-press ring.
    if (button === 0 && this.longPressable(cell)) this.wake(this.time);
  }

  pointerMove(x: number, y: number, inside: boolean): void {
    const cell = inside ? this.cellAt(x, y) : -1;
    if (cell !== this.hover) {
      this.hover = cell;
      if (cell >= 0 && !this.keyboard) this.cursor = cell;
      this.bump();
    }
    const press = this.press;
    if (press && press.cell !== cell) {
      press.cell = cell;
      press.start = this.time;
      this.updatePress();
    }
  }

  pointerUp(x: number, y: number): void {
    const press = this.press;
    if (!press) return;
    this.press = null;
    this.updatePress();
    if (press.consumed || !this.interactive) return;
    const cell = this.cellAt(x, y);
    if (cell < 0) return;
    if (press.button === 0 && this.board.canOpen(cell)) this.open(cell);
    else if (press.button <= 1 && this.board.isOpen(cell)) this.chord(cell);
  }

  keyDown(code: string): void {
    if (!this.interactive) return;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const move = moves[code];
    if (move) {
      const cols = this.cols;
      const start = this.cursor >= 0 ? this.cursor : Math.floor(this.rows / 2) * cols + (cols >> 1);
      const x = Math.min(cols - 1, Math.max(0, (start % cols) + move[0]));
      const y = Math.min(this.rows - 1, Math.max(0, Math.floor(start / cols) + move[1]));
      this.cursor = y * cols + x;
      this.keyboard = true;
      this.bump();
      return;
    }
    const cell = this.cursor;
    if (cell < 0) return;
    if (code === 'KeyF') this.mark(cell);
    else if (code === 'Space' || code === 'Enter') {
      if (this.board.canOpen(cell)) this.open(cell);
      else if (this.board.isOpen(cell)) this.chord(cell);
    }
  }

  cancel(): void {
    if (!this.press) return;
    this.press = null;
    this.updatePress();
  }

  private longPressable(cell: number): boolean {
    return cell >= 0 && !this.board.isOpen(cell);
  }

  /** Works out which cells look pushed in under the press. */
  private updatePress(): void {
    this.pressed.fill(0);
    const press = this.press;
    if (press && press.cell >= 0 && !press.consumed) {
      const { cell, button } = press;
      if (this.board.isOpen(cell)) {
        if (this.board.count[cell] !== 0) {
          for (const n of this.board.chordTargets(cell).covered) {
            if (this.board.canOpen(n)) this.pressed[n] = 1;
          }
        }
      } else if (button === 1) {
        for (const n of [cell, ...this.board.neighbours(cell)]) {
          if (this.board.canOpen(n)) this.pressed[n] = 1;
        }
      } else if (this.board.canOpen(cell)) {
        this.pressed[cell] = 1;
      }
    }
    this.refreshMood();
    this.bump();
  }

  private refreshMood(): void {
    const status = this.status.value;
    if (status === 'won') this.mood.set('cool');
    else if (status === 'lost') this.mood.set('dead');
    else this.mood.set(this.press && !this.press.consumed ? 'worried' : 'smile');
  }

  // Moves -----------------------------------------------------------------

  private open(cell: number): void {
    this.opening([cell], 0);
  }

  /** Opens every covered neighbour of a number whose flags are all placed. */
  private chord(cell: number): void {
    if (!this.board.canChord(cell)) return;
    this.opening(this.board.chordTargets(cell).covered, 1);
  }

  private opening(cells: number[], baseDepth: number): void {
    if (this.status.value === 'ready') {
      this.status.set('playing');
      this.startedAt = performance.now();
      this.elapsedBefore = 0;
    }
    const opened: [number, number][] = [];
    let hit: number | null = null;
    for (const cell of cells) {
      const result = this.board.open(cell);
      for (const [c, depth] of result.opened) opened.push([c, depth + baseDepth]);
      hit ??= result.hit;
    }

    let deepest = 0;
    for (const [, depth] of opened) deepest = Math.max(deepest, depth);
    // Wide openings ripple out faster, so none takes more than half a second.
    const step = Math.min(0.022, 0.5 / Math.max(1, deepest));
    for (const [c, depth] of opened) this.revealAt[c] = this.time + depth * step;
    this.wake(this.time + deepest * step + POP);
    if (opened.length > 0) this.revealSound(opened.length, deepest * step);

    if (hit !== null) this.lose(hit);
    else if (this.board.cleared) this.win();
    this.bump();
  }

  private mark(cell: number): void {
    const next = this.board.mark(cell, this.questions);
    if (next === null) return;
    this.markAt[cell] = this.time;
    this.minesLeft.set(this.board.mines - this.board.flags);
    this.wake(this.time + DROP);
    const sound = this.options.sound;
    if (next === FLAG) {
      sound.play([
        { wave: 'triangle', freq: 660, to: 990, dur: 0.07, gain: 0.2 },
        { wave: 'noise', freq: 3000, dur: 0.04, gain: 0.08, at: 0.05 },
      ]);
    } else if (next === QUESTION) {
      sound.play({ wave: 'triangle', freq: 880, to: 700, dur: 0.08, gain: 0.16 });
    } else {
      sound.play({ wave: 'triangle', freq: 700, to: 420, dur: 0.07, gain: 0.16 });
    }
    this.bump();
  }

  private revealSound(count: number, span: number): void {
    const sound = this.options.sound;
    if (count === 1) {
      sound.play([
        { wave: 'noise', freq: 4200, to: 1200, dur: 0.035, gain: 0.22 },
        { wave: 'triangle', freq: 520, dur: 0.05, gain: 0.12 },
      ]);
      return;
    }
    // A run of rising ticks across the ripple.
    const ticks = Math.min(12, 2 + Math.floor(count / 6));
    const tones: Tone[] = [];
    for (let i = 0; i < ticks; i++) {
      tones.push({
        wave: 'triangle',
        freq: 480 * 2 ** (i / 9),
        at: (i / ticks) * Math.max(0.12, span),
        dur: 0.04,
        gain: 0.1,
        pan: Math.sin(i * 1.7) * 0.4,
      });
    }
    tones.push({ wave: 'noise', freq: 5000, to: 900, dur: 0.06, gain: 0.18 });
    sound.play(tones);
  }

  private lose(hit: number): void {
    this.elapsedBefore = this.elapsed();
    this.hitCell = hit;
    this.lostAt = this.time;
    this.revealAt[hit] = this.time;
    this.boomAt[hit] = this.time;
    this.press = null;
    this.status.set('lost');
    this.refreshMood();
    this.pressed.fill(0);

    const { x, y } = this.centre(hit);
    this.explode(x, y, 1);
    this.shake.add(9);

    // The other mines go off one after another, nearest first.
    const hx = hit % this.cols;
    const hy = Math.floor(hit / this.cols);
    const mines: number[] = [];
    for (let i = 0; i < this.board.size; i++) {
      if (i !== hit && this.board.isMine(i) && this.board.state[i] !== FLAG) mines.push(i);
    }
    const distance = (i: number) =>
      Math.hypot((i % this.cols) - hx, Math.floor(i / this.cols) - hy);
    mines.sort((a, b) => distance(a) - distance(b));
    const step = Math.min(0.08, 1.6 / Math.max(1, mines.length));
    mines.forEach((m, k) => (this.boomAt[m] = this.time + 0.35 + k * step));
    this.chain = mines;
    this.chainNext = 0;
    this.wake(this.time + 0.35 + mines.length * step + 1.2);

    const sound = this.options.sound;
    const tones: Tone[] = [
      { wave: 'noise', freq: 2400, to: 120, dur: 0.9, gain: 0.45 },
      { wave: 'sine', freq: 120, to: 35, dur: 0.7, gain: 0.5 },
      { wave: 'square', freq: 220, to: 60, dur: 0.25, gain: 0.1 },
    ];
    for (let k = 0; k < Math.min(14, mines.length); k++) {
      const m = mines[k];
      if (m === undefined) break;
      tones.push({
        wave: 'noise',
        freq: 1600,
        to: 200,
        dur: 0.22,
        gain: 0.16,
        at: 0.35 + k * step,
        pan: ((m % this.cols) / this.cols) * 1.6 - 0.8,
      });
    }
    sound.play(tones);
  }

  private win(): void {
    this.finalTime = Math.round(this.elapsed() * 10) / 10;
    this.elapsedBefore = this.finalTime;
    this.seconds.set(Math.min(999, Math.floor(this.finalTime)));
    this.winAt = this.time;
    this.press = null;
    this.pressed.fill(0);
    // Every mine gets its flag, landing in a wave across the board.
    const span = this.cols + this.rows;
    for (const m of this.board.flagAllMines()) {
      const diagonal = (m % this.cols) + Math.floor(m / this.cols);
      this.markAt[m] = this.time + 0.2 + (diagonal / span) * 0.7;
    }
    this.minesLeft.set(0);
    this.status.set('won');
    this.refreshMood();
    this.wake(this.time + FINALE + 0.1);

    for (let i = 0; i < 6; i++) {
      this.confetti.burst((this.width * (i + 0.5)) / 6, -4, {
        count: 22,
        speed: [60, 220],
        angle: Math.PI / 2,
        spread: 1.6,
        color: ['#ffd54f', '#4fc3f7', '#ef5350', '#66bb6a', '#ba68c8', '#ffffff'],
        size: [3, 6],
        life: [1.2, 2.2],
      });
    }
    this.options.sound.play(
      [523, 659, 784, 1047, 784, 1047, 1319].map((freq, i) => ({
        wave: i < 4 ? ('square' as const) : ('triangle' as const),
        freq,
        at: i * 0.09 + (i >= 4 ? 0.08 : 0),
        dur: i === 6 ? 0.45 : 0.12,
        gain: 0.13,
      })),
    );
  }

  private explode(x: number, y: number, power: number): void {
    this.particles.burst(x, y, {
      count: Math.round(26 * power),
      speed: [60 * power, 260 * power],
      color: ['#fff3c4', '#ffd54f', '#ff9800', '#ff5722', '#e53935'],
      size: [2, 5],
      life: [0.3, 0.8],
    });
    this.particles.burst(x, y, {
      count: Math.round(10 * power),
      speed: [20, 80 * power],
      color: ['#3a3f48', '#5a606b', '#23262c'],
      size: [4, 8],
      life: [0.6, 1.2],
      vy: -60,
    });
  }

  centre(cell: number): { x: number; y: number } {
    return {
      x: EDGE + (cell % this.cols) * CELL + CELL / 2,
      y: EDGE + Math.floor(cell / this.cols) * CELL + CELL / 2,
    };
  }

  // Loop ------------------------------------------------------------------

  /** Keeps the loop running until at least `until`. */
  private wake(until: number): void {
    this.animEnd = Math.max(this.animEnd, until);
    this.animating.set(true);
  }

  private bump(): void {
    this.version.set(this.version.value + 1);
  }

  update(dt: number): void {
    this.time += dt;
    this.particles.update(dt);
    this.confetti.update(dt);
    this.shake.update(dt);

    // Mines in a lost game going off in turn.
    while (this.chainNext < this.chain.length) {
      const m = this.chain[this.chainNext];
      if (m === undefined || (this.boomAt[m] ?? 0) > this.time) break;
      const { x, y } = this.centre(m);
      this.explode(x, y, 0.45);
      this.shake.add(2.5);
      this.chainNext++;
    }

    // A long press flags the cell.
    const press = this.press;
    let holding = false;
    if (press?.button === 0 && !press.consumed && this.longPressable(press.cell)) {
      holding = true;
      if (this.time - press.start >= LONG_PRESS) {
        press.consumed = true;
        this.mark(press.cell);
        this.updatePress();
        holding = false;
      }
    }

    const status = this.status.value;
    if ((status === 'won' || status === 'lost') && !this.finished.value) {
      const since = this.time - (status === 'won' ? this.winAt : this.lostAt);
      if (since >= FINALE) this.finished.set(true);
    }

    const busy =
      holding || this.time < this.animEnd || this.particles.count > 0 || this.confetti.count > 0;
    if (!busy) this.animating.set(false);
  }

  render(ctx: CanvasRenderingContext2D): void {
    renderField(ctx, this);
  }
}
