/**
 * The alien formation: five rows of eleven that march one alien at a
 * time, so the whole block ripples across, steps down at the side and
 * turns. With fewer aliens each pass is shorter, so the march speeds up.
 */
import { randInt } from '../engine';
import {
  ROW_SPECIES,
  SPECIES,
  W,
  type drawSprite,
  solid,
  widthOf,
  type Art,
  type Bitmap,
} from './art';

const COLS = 11;
const ROWS = 5;
const COL_GAP = 16;
const ROW_GAP = 16;
const LEFT = 24;
const TOP = 40;
/** How much lower the formation starts in each wave. */
const WAVE_DROP = [0, 8, 16, 24, 24, 24, 32, 32, 32];
export const ALIEN_H = 8;
/** The formation turns when an alien gets this close to the side. */
const EDGE = 6;
const STEP_X = 2;
const STEP_DOWN = 8;
/** Alien moves per second at wave 1. */
const MARCH_RATE = 70;

export interface Alien {
  x: number;
  y: number;
  row: number;
  col: number;
  w: number;
  frame: number;
  alive: boolean;
  frames: readonly Bitmap[];
}

export interface FormationEvents {
  /** A pass through the formation began: the march's beat. */
  pass: () => void;
  /** An alien stepped; return false to stop the march for now. */
  moved: (alien: Alien) => boolean;
}

export class Formation {
  /** Bottom row first, left to right: the order they step in. */
  aliens: Alien[] = [];
  alive = 0;
  private dir = 1;
  /** Whether this pass steps down instead of across. */
  private dropping = false;
  /** Set when an alien touches the side: the next pass steps down and turns. */
  private turning = false;
  private cursor = 0;
  private budget = 0;
  /** The march holds still for a moment while an alien bursts. */
  private freeze = 0;
  private rate = MARCH_RATE;

  constructor(private readonly events: FormationEvents) {}

  setup(wave: number): void {
    const top = TOP + (WAVE_DROP[Math.min(wave - 1, WAVE_DROP.length - 1)] ?? 0);
    this.aliens = [];
    for (let row = ROWS - 1; row >= 0; row--) {
      const frames = SPECIES[ROW_SPECIES[row] ?? 0] ?? [];
      const w = widthOf(frames[0] ?? []);
      for (let col = 0; col < COLS; col++) {
        this.aliens.push({
          x: LEFT + col * COL_GAP + Math.floor((COL_GAP - w) / 2),
          y: top + row * ROW_GAP,
          row,
          col,
          w,
          frame: 0,
          alive: true,
          frames,
        });
      }
    }
    this.alive = this.aliens.length;
    this.dir = 1;
    this.dropping = false;
    this.turning = false;
    this.cursor = 0;
    this.budget = 0;
    this.freeze = 0;
    this.rate = MARCH_RATE * (1 + 0.07 * Math.min(wave - 1, 8));
  }

  march(dt: number): void {
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.budget += this.rate * dt;
    while (this.budget >= 1 && this.alive > 0) {
      this.budget -= 1;
      if (!this.step()) return;
    }
  }

  /** Moves the next alien one step; false if the march should stop. */
  private step(): boolean {
    let alien: Alien | undefined;
    while (!alien) {
      if (this.cursor >= this.aliens.length) this.startPass();
      const next = this.aliens[this.cursor++];
      if (next?.alive) alien = next;
    }
    if (this.dropping) alien.y += STEP_DOWN;
    else alien.x += this.dir * STEP_X;
    alien.frame = 1 - alien.frame;
    if (!this.dropping && (this.dir > 0 ? alien.x + alien.w >= W - EDGE : alien.x <= EDGE)) {
      this.turning = true;
    }
    return this.events.moved(alien);
  }

  private startPass(): void {
    this.cursor = 0;
    this.dropping = this.turning;
    if (this.turning) {
      this.dir = -this.dir;
      this.turning = false;
    }
    this.events.pass();
  }

  kill(alien: Alien): void {
    alien.alive = false;
    this.alive--;
    this.freeze = 0.12;
  }

  /** The alien a shot at x between two heights hits, if any. */
  hit(x: number, top: number, bottom: number): Alien | undefined {
    for (const alien of this.aliens) {
      if (!alien.alive || x < alien.x || x >= alien.x + alien.w) continue;
      if (bottom <= alien.y || top >= alien.y + ALIEN_H) continue;
      // Only the alien itself counts, not the gaps between its legs.
      const bitmap = alien.frames[alien.frame] ?? [];
      const from = Math.max(0, Math.floor(top - alien.y));
      const to = Math.min(ALIEN_H, Math.ceil(bottom - alien.y));
      for (let y = from; y < to; y++) if (solid(bitmap, x - alien.x, y)) return alien;
    }
    return undefined;
  }

  /** The lowest alien left in a column. */
  private bottomOf(col: number): Alien | undefined {
    return this.aliens.find((alien) => alien.alive && alien.col === col);
  }

  /** The lowest alien in a random column. */
  randomShooter(): Alien | undefined {
    const n = this.aliens.length;
    const start = randInt(0, n - 1);
    for (let k = 0; k < n; k++) {
      const alien = this.aliens[(start + k) % n];
      if (alien?.alive) return this.bottomOf(alien.col);
    }
    return undefined;
  }

  /** The lowest alien in the column nearest x. */
  shooterNear(x: number): Alien | undefined {
    let best: Alien | undefined;
    let distance = Infinity;
    for (const alien of this.aliens) {
      if (!alien.alive) continue;
      const d = Math.abs(alien.x + alien.w / 2 - x);
      if (d < distance) {
        distance = d;
        best = alien;
      }
    }
    return best && this.bottomOf(best.col);
  }

  /** Draws the first `shown` aliens (a new wave appears one by one). */
  draw(ctx: CanvasRenderingContext2D, art: Art, shown: number, draw: typeof drawSprite): void {
    for (let i = 0; i < shown; i++) {
      const alien = this.aliens[i];
      if (!alien?.alive) continue;
      const sprite = art.aliens[alien.row]?.[alien.frame];
      if (sprite) draw(ctx, sprite, alien.x, alien.y);
    }
  }
}
