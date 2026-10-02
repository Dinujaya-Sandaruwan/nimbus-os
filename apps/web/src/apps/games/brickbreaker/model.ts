/**
 * Brick Breaker: keep the ball in play with the paddle and knock out every
 * brick. Tough bricks crack before they go, metal ones never do, and
 * explosive ones take their neighbours with them. Capsules from broken
 * bricks widen the paddle, split the ball, slow it, arm the paddle with
 * lasers, make it catch the ball, or give an extra life.
 *
 * The ball moves in small steps, one axis at a time, so it never passes
 * through a brick however fast it goes.
 */
import {
  FloatingText,
  Layer,
  Particles,
  Shake,
  Signal,
  clamp,
  lerp,
  pick,
  rand,
  type CanvasGame,
  type GameSound,
  type Input,
  type Tone,
} from '../engine';
import {
  BALL_R,
  BALL_SPRITE,
  CAPSULE_H,
  CAPSULE_W,
  GLOW_SPRITE,
  PADDLE_H,
  THEMES,
  drawCapsule,
  drawPaddle,
  paintBackground,
  paintBall,
  paintBricks,
  paintGlow,
} from './art';
import {
  BRICK_H,
  BRICK_W,
  COLS,
  GRID_ROWS,
  GRID_TOP,
  HEIGHT,
  LAYOUTS,
  WALL,
  WIDTH,
  buildLevel,
  type Brick,
} from './levels';
import { POWERS, TIMED, randomPower, type PowerType } from './powers';
import {
  BLAST_TIME,
  EMBER_SPRITE,
  drawBanner,
  drawBlasts,
  drawBolts,
  drawTimers,
  paintEmber,
  type Blast,
  type Point,
} from './scene';
import { SOUNDS, type SoundName } from './sounds';

export type Status = 'ready' | 'playing' | 'paused' | 'cleared' | 'over';

export const PADDLE_Y = HEIGHT - 46;
const PADDLE_W = 92;
const WIDE_W = 144;
/** Paddle speed with the keys, units per second. */
const KEY_SPEED = 660;
const START_LIVES = 3;
const MAX_LIVES = 9;
const MAX_BALLS = 9;
const BASE_SPEED = 310;
const MAX_SPEED = 600;
/** The steepest bounce off the paddle's ends, from straight up. */
const MAX_ANGLE = 1.05;
/** The ball never flies flatter than this (as a share of its speed upwards). */
const MIN_RISE = 0.3;
const SLOW = 0.62;
const TRAIL = 12;
const DROP_CHANCE = 0.14;
const LASER_SPEED = 820;
const LASER_COOLDOWN = 0.28;
const CAPSULE_SPEED = 135;
const EXTRA_LIFE_EVERY = 25_000;
/** Seconds a caught ball waits before it goes by itself. */
const HOLD_TIME = 2.5;
/** Seconds of fireworks after the last brick goes. */
const CLEAR_TIME = 2;

type Phase = 'play' | 'lost' | 'clearing';

export interface Ball {
  x: number;
  y: number;
  /** Where it was before the last update, to draw between. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  /** Held on the paddle, `offset` from its centre. */
  stuck: boolean;
  offset: number;
  held: number;
  /** Recent positions, x then y, in a ring. */
  trail: Float32Array;
  trailHead: number;
  trailCount: number;
}

export interface Capsule {
  x: number;
  y: number;
  type: PowerType;
}

/** A brick that has gone off, or is about to. */
interface Fuse {
  brick: Brick;
  left: number;
}

export interface BrickBreakerOptions {
  sound: GameSound;
}

const blankTimers = (): Record<PowerType, number> => ({
  wide: 0,
  multi: 0,
  slow: 0,
  laser: 0,
  catch: 0,
  life: 0,
});

const FIREWORKS = [
  ['#fff3b0', '#ffd23f', '#ff9f1c'],
  ['#d6f4ff', '#5ac8ff', '#1f7aff'],
  ['#ffd6f0', '#ff6fb5', '#d6246e'],
  ['#e1ffd0', '#7de35a', '#2f9e1c'],
];

export class BrickBreakerGame implements CanvasGame {
  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly step = 1 / 120;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly lives = new Signal(START_LIVES);
  readonly level = new Signal(1);
  /** Points the last cleared level was worth. */
  readonly bonus = new Signal(0);

  private bricks: Brick[] = [];
  private grid: (Brick | null)[] = [];
  /** Bricks still to break (metal ones don't count). */
  private left = 0;
  private levelName = '';
  private balls: Ball[] = [];
  private capsules: Capsule[] = [];
  private bolts: Point[] = [];
  private blasts: Blast[] = [];
  private fuses: Fuse[] = [];
  private flashes: Fuse[] = [];
  private timers = blankTimers();

  private paddleX = WIDTH / 2;
  private paddlePrev = WIDTH / 2;
  private paddleW = PADDLE_W;
  private pointerX = -1;
  /** How far the paddle dips after a hit, 0–1. */
  private bump = 0;
  private speed = BASE_SPEED;
  /** Bricks broken since the ball last touched the paddle. */
  private combo = 0;
  private cooldown = 0;
  /** Waiting for the player to launch the first ball of a life. */
  private serving = true;
  /** Seconds the level's name stays up. */
  private intro = 0;
  private phase: Phase = 'play';
  private phaseTime = 0;
  private fireworkTime = 0;
  private time = 0;
  private nextLife = EXTRA_LIFE_EVERY;
  private readonly lastSound = new Map<string, number>();

  private readonly chips = new Particles({ gravity: 560, drag: 0.6, max: 600 });
  private readonly sparks = new Particles({ drag: 2.6, glow: true, max: 700 });
  private readonly texts = new FloatingText('800 13px system-ui, sans-serif');
  private readonly shake = new Shake();
  private readonly backgrounds = THEMES.map(
    (theme, i) => new Layer(WIDTH, HEIGHT, (ctx) => paintBackground(ctx, theme, 5 + i * 13)),
  );
  private readonly brickLayer = new Layer(WIDTH, HEIGHT, (ctx) => paintBricks(ctx, this.bricks));
  private readonly ballSprite = new Layer(BALL_SPRITE, BALL_SPRITE, paintBall);
  private readonly glowSprite = new Layer(GLOW_SPRITE, GLOW_SPRITE, paintGlow);
  private readonly emberSprite = new Layer(EMBER_SPRITE, EMBER_SPRITE, paintEmber);

  constructor(private readonly options: BrickBreakerOptions) {
    this.loadLevel(1);
  }

  /** What a player sees, for a computer player: the paddle, balls, bricks and capsules. */
  get paddle(): { readonly x: number; readonly width: number } {
    return { x: this.paddleX, width: this.paddleW };
  }

  get ballsInPlay(): readonly Readonly<Ball>[] {
    return this.balls;
  }

  get bricksStanding(): readonly Readonly<Brick>[] {
    return this.bricks;
  }

  get fallingCapsules(): readonly Readonly<Capsule>[] {
    return this.capsules;
  }

  /** Seconds left on each timed power. */
  get powerTimers(): Readonly<Record<PowerType, number>> {
    return this.timers;
  }

  /** Starts a new game from the first level. */
  start(): void {
    this.score.set(0);
    this.lives.set(START_LIVES);
    this.nextLife = EXTRA_LIFE_EVERY;
    this.loadLevel(1);
    this.status.set('playing');
  }

  /** Goes on to the next level after one is cleared. */
  nextLevel(): void {
    if (this.status.value !== 'cleared') return;
    this.loadLevel(this.level.value + 1);
    this.status.set('playing');
  }

  pause(): void {
    if (this.status.value === 'playing') this.status.set('paused');
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  private loadLevel(level: number): void {
    this.level.set(level);
    const { name, bricks, grid } = buildLevel(level - 1);
    this.levelName = name;
    this.bricks = bricks;
    this.grid = grid;
    this.left = bricks.filter((brick) => brick.kind !== 'metal').length;
    this.brickLayer.invalidate();
    this.capsules = [];
    this.bolts = [];
    this.blasts = [];
    this.fuses = [];
    this.flashes = [];
    this.chips.clear();
    this.sparks.clear();
    this.texts.clear();
    this.shake.reset();
    this.phase = 'play';
    this.intro = 2.4;
    this.paddleX = WIDTH / 2;
    this.newLife();
  }

  /** Each time round the levels, the ball starts faster and tops out faster. */
  private get laps(): number {
    return Math.floor((this.level.value - 1) / LAYOUTS.length);
  }

  private get baseSpeed(): number {
    return BASE_SPEED * (1 + 0.12 * this.laps) + 8 * ((this.level.value - 1) % LAYOUTS.length);
  }

  private get maxSpeed(): number {
    return MAX_SPEED * (1 + 0.1 * this.laps);
  }

  private get ballSpeed(): number {
    return this.speed * (this.timers.slow > 0 ? SLOW : 1);
  }

  private newLife(): void {
    this.timers = blankTimers();
    this.paddleW = PADDLE_W;
    this.speed = this.baseSpeed;
    this.combo = 0;
    this.serving = true;
    this.paddlePrev = this.paddleX;
    const ball = makeBall(this.paddleX, PADDLE_Y - BALL_R, 0, 0);
    ball.stuck = true;
    this.balls = [ball];
  }

  update(dt: number, input: Input): void {
    this.time += dt;
    this.chips.update(dt);
    this.sparks.update(dt);
    this.texts.update(dt);
    this.shake.update(dt);
    this.bump = Math.max(0, this.bump - dt * 7);
    for (const blast of this.blasts) blast.age += dt;
    this.blasts = this.blasts.filter((blast) => blast.age < BLAST_TIME);
    for (const flash of this.flashes) flash.left -= dt;
    this.flashes = this.flashes.filter((flash) => flash.left > 0);
    if (this.status.value !== 'playing') return;

    if (this.phase === 'clearing') {
      this.celebrate(dt);
      return;
    }
    this.movePaddle(dt, input);
    if (this.phase === 'lost') {
      this.phaseTime -= dt;
      if (this.phaseTime > 0) return;
      if (this.lives.value <= 0) {
        this.status.set('over');
        return;
      }
      this.phase = 'play';
      this.newLife();
      return;
    }

    this.intro = Math.max(0, this.intro - dt);
    this.tickPowers(dt);
    this.cooldown -= dt;
    this.speed = Math.min(this.maxSpeed, this.speed + 1.2 * dt);
    if (
      input.pressed('Space', 'ArrowUp', 'KeyW') ||
      (input.clicked && input.pointer.button === 0)
    ) {
      this.act();
    }

    let kept = 0;
    let lastX = WIDTH / 2;
    for (const ball of this.balls) {
      if (this.moveBall(ball, dt)) this.balls[kept++] = ball;
      else lastX = ball.x;
    }
    this.balls.length = kept;
    this.moveBolts(dt);
    this.moveCapsules(dt);
    this.burnFuses(dt);

    // Blasts still going off finish before the level ends.
    if (this.left === 0) {
      if (this.fuses.length === 0) this.clearLevel();
    } else if (this.balls.length === 0) this.loseLife(lastX);
  }

  private movePaddle(dt: number, input: Input): void {
    this.paddlePrev = this.paddleX;
    const axis = input.axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']);
    if (axis !== 0) this.paddleX += axis * KEY_SPEED * dt;
    else if (input.pointer.inside && input.pointer.x !== this.pointerX) {
      this.paddleX = input.pointer.x;
    }
    this.pointerX = input.pointer.x;
    const width = this.timers.wide > 0 ? WIDE_W : PADDLE_W;
    this.paddleW += (width - this.paddleW) * Math.min(1, dt * 10);
    const half = this.paddleW / 2;
    this.paddleX = clamp(this.paddleX, WALL + half, WIDTH - WALL - half);
  }

  /** Space or a click: launches a held ball, or fires the lasers. */
  private act(): void {
    const held = this.balls.filter((ball) => ball.stuck);
    if (held.length > 0) {
      for (const ball of held) this.launch(ball);
      this.play('launch', SOUNDS.launch());
      return;
    }
    if (this.timers.laser > 0 && this.cooldown <= 0) this.fire();
  }

  private launch(ball: Ball): void {
    const angle = this.serving
      ? rand(-0.35, 0.35)
      : clamp(ball.offset / (this.paddleW / 2), -1, 1) * MAX_ANGLE * 0.85;
    const speed = this.ballSpeed;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
    ball.stuck = false;
    this.serving = false;
    this.intro = Math.min(this.intro, 0.4);
  }

  private tickPowers(dt: number): void {
    for (const type of TIMED) {
      if (this.timers[type] <= 0) continue;
      this.timers[type] = Math.max(0, this.timers[type] - dt);
      if (this.timers[type] > 0) continue;
      if (type === 'catch') {
        for (const ball of this.balls) if (ball.stuck && !this.serving) this.launch(ball);
      }
      this.play('expire', SOUNDS.expire());
    }
  }

  /** Moves a ball on; false when it has fallen out of play. */
  private moveBall(ball: Ball, dt: number): boolean {
    ball.px = ball.x;
    ball.py = ball.y;
    if (ball.stuck) {
      ball.px = this.paddlePrev + ball.offset;
      ball.x = this.paddleX + ball.offset;
      ball.y = PADDLE_Y - BALL_R;
      ball.py = ball.y;
      ball.trailCount = 0;
      if (!this.serving) {
        ball.held += dt;
        if (ball.held > HOLD_TIME) this.launch(ball);
      }
      return true;
    }

    // Keep it at the current speed, and never too flat to come back down.
    const speed = this.ballSpeed;
    const length = Math.hypot(ball.vx, ball.vy) || 1;
    let ux = ball.vx / length;
    let uy = ball.vy / length;
    if (Math.abs(uy) < MIN_RISE) {
      uy = uy > 0 ? MIN_RISE : -MIN_RISE;
      ux = (ux < 0 ? -1 : 1) * Math.sqrt(1 - MIN_RISE * MIN_RISE);
    }
    ball.vx = ux * speed;
    ball.vy = uy * speed;

    const steps = Math.max(1, Math.ceil((speed * dt) / (BALL_R * 0.5)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const result = this.stepBall(ball, h);
      if (result === 'out') return false;
      if (result === 'held') break;
    }

    ball.trail[ball.trailHead * 2] = ball.x;
    ball.trail[ball.trailHead * 2 + 1] = ball.y;
    ball.trailHead = (ball.trailHead + 1) % TRAIL;
    ball.trailCount = Math.min(TRAIL, ball.trailCount + 1);
    return true;
  }

  /**
   * One small step, across then up or down, bouncing off what it meets.
   * Says whether the ball fell out or the paddle caught it.
   */
  private stepBall(ball: Ball, h: number): 'out' | 'held' | 'moving' {
    ball.x += ball.vx * h;
    if (ball.x < WALL + BALL_R) {
      ball.x = WALL + BALL_R;
      ball.vx = Math.abs(ball.vx);
      this.wallHit(ball);
    } else if (ball.x > WIDTH - WALL - BALL_R) {
      ball.x = WIDTH - WALL - BALL_R;
      ball.vx = -Math.abs(ball.vx);
      this.wallHit(ball);
    } else {
      const brick = this.touching(ball);
      if (brick) {
        ball.x -= ball.vx * h;
        ball.vx = -ball.vx;
        this.hitBrick(brick, ball);
      }
    }

    const before = ball.y;
    ball.y += ball.vy * h;
    if (ball.y < WALL + BALL_R) {
      ball.y = WALL + BALL_R;
      ball.vy = Math.abs(ball.vy);
      this.wallHit(ball);
    } else {
      const brick = this.touching(ball);
      if (brick) {
        ball.y -= ball.vy * h;
        ball.vy = -ball.vy;
        this.hitBrick(brick, ball);
      }
    }

    if (ball.vy > 0 && before + BALL_R <= PADDLE_Y + 1 && ball.y + BALL_R >= PADDLE_Y) {
      const reach = this.paddleW / 2 + BALL_R * 0.6;
      const offset = ball.x - this.paddleX;
      if (Math.abs(offset) <= reach && this.paddleHit(ball, offset / reach)) return 'held';
    }
    return ball.y - BALL_R < HEIGHT ? 'moving' : 'out';
  }

  /** The brick the ball overlaps most, if any. */
  private touching(ball: Ball): Brick | null {
    const c0 = Math.max(0, Math.floor((ball.x - BALL_R - WALL) / BRICK_W));
    const c1 = Math.min(COLS - 1, Math.floor((ball.x + BALL_R - WALL) / BRICK_W));
    const r0 = Math.max(0, Math.floor((ball.y - BALL_R - GRID_TOP) / BRICK_H));
    const r1 = Math.min(GRID_ROWS - 1, Math.floor((ball.y + BALL_R - GRID_TOP) / BRICK_H));
    let best: Brick | null = null;
    let nearest = BALL_R * BALL_R;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const brick = this.grid[row * COLS + col];
        if (!brick) continue;
        const dx = ball.x - clamp(ball.x, brick.x, brick.x + BRICK_W);
        const dy = ball.y - clamp(ball.y, brick.y, brick.y + BRICK_H);
        const distance = dx * dx + dy * dy;
        if (distance < nearest) {
          nearest = distance;
          best = brick;
        }
      }
    }
    return best;
  }

  private brickAt(x: number, y: number): Brick | null {
    const col = Math.floor((x - WALL) / BRICK_W);
    const row = Math.floor((y - GRID_TOP) / BRICK_H);
    if (col < 0 || col >= COLS || row < 0 || row >= GRID_ROWS) return null;
    return this.grid[row * COLS + col] ?? null;
  }

  private wallHit(ball: Ball): void {
    this.play('wall', SOUNDS.wall(ball.x));
  }

  /** Bounces the ball off the paddle, and says whether the paddle caught it. */
  private paddleHit(ball: Ball, offset: number): boolean {
    const angle = offset * MAX_ANGLE;
    const speed = this.ballSpeed;
    ball.vx = Math.sin(angle) * speed;
    ball.vy = -Math.cos(angle) * speed;
    ball.y = PADDLE_Y - BALL_R;
    this.combo = 0;
    this.bump = 1;
    this.speed = Math.min(this.maxSpeed, this.speed + 3);
    this.sparks.burst(ball.x, PADDLE_Y, {
      count: 8,
      speed: [40, 140],
      color: ['#bfe9ff', '#5ac8ff'],
      angle: -Math.PI / 2,
      spread: 2.2,
      size: [1.5, 2.5],
      life: [0.15, 0.35],
    });
    this.play('paddle', SOUNDS.paddle(ball.x));
    if (this.timers.catch > 0) {
      ball.stuck = true;
      ball.held = 0;
      ball.offset = clamp(ball.x - this.paddleX, -this.paddleW / 2 + 4, this.paddleW / 2 - 4);
      ball.vx = 0;
      ball.vy = 0;
      return true;
    }
    return false;
  }

  /** A ball or laser struck a brick. */
  private hitBrick(brick: Brick, at: Point | null): void {
    const x = at?.x ?? brick.x + BRICK_W / 2;
    const y = at?.y ?? brick.y + BRICK_H;
    if (brick.kind === 'metal') {
      this.flashes.push({ brick, left: 0.12 });
      this.sparks.burst(x, y, {
        count: 6,
        speed: [60, 200],
        color: ['#fff6cf', '#ffd76a'],
        size: [1.2, 2.2],
        life: [0.15, 0.35],
      });
      this.play('metal', SOUNDS.metal(x));
      return;
    }
    brick.hits--;
    if (brick.hits > 0) {
      this.flashes.push({ brick, left: 0.12 });
      this.brickLayer.invalidate();
      this.addScore(10);
      this.chips.burst(x, y, {
        count: 6,
        speed: [40, 140],
        color: [brick.shade.light, brick.shade.base],
        size: [1.5, 3],
        life: [0.3, 0.6],
      });
      this.play('crack', SOUNDS.crack(x));
      return;
    }
    this.destroy(brick, false);
  }

  private destroy(brick: Brick, blasted: boolean): void {
    this.grid[brick.row * COLS + brick.col] = null;
    const index = this.bricks.indexOf(brick);
    if (index >= 0) this.bricks.splice(index, 1);
    this.left--;
    this.brickLayer.invalidate();

    const cx = brick.x + BRICK_W / 2;
    const cy = brick.y + BRICK_H / 2;
    const base = brick.kind === 'tough' ? 40 * brick.max : brick.kind === 'explosive' ? 70 : 50;
    const points = base + 10 * Math.min(this.combo, 20);
    this.combo++;
    this.addScore(points);
    this.texts.add(cx, cy, `+${points}`, brick.shade.light);

    const { light, base: body, dark } = brick.shade;
    this.chips.burst(cx, cy, {
      count: 14,
      speed: [60, 230],
      color: [light, body, body, dark],
      size: [2, 5],
      life: [0.5, 1.1],
      vy: -50,
    });
    this.sparks.burst(cx, cy, {
      count: 6,
      speed: [20, 90],
      color: light,
      size: [1.5, 3],
      life: [0.2, 0.45],
    });
    this.play('brick', SOUNDS.brick(brick.row, cx));

    if (Math.random() < (blasted ? DROP_CHANCE / 3 : DROP_CHANCE)) {
      this.capsules.push({ x: cx, y: cy, type: randomPower(this.lives.value) });
    }
    if (brick.kind === 'explosive') this.fuses.push({ brick, left: 0.08 });
  }

  private burnFuses(dt: number): void {
    if (this.fuses.length === 0) return;
    const ready: Brick[] = [];
    for (const fuse of this.fuses) {
      fuse.left -= dt;
      if (fuse.left <= 0) ready.push(fuse.brick);
    }
    this.fuses = this.fuses.filter((fuse) => fuse.left > 0);
    for (const brick of ready) this.explode(brick);
  }

  /** An explosive brick goes off, destroying the bricks round it. */
  private explode(brick: Brick): void {
    const x = brick.x + BRICK_W / 2;
    const y = brick.y + BRICK_H / 2;
    this.blasts.push({ x, y, age: 0 });
    this.shake.add(7);
    this.sparks.burst(x, y, {
      count: 42,
      speed: [80, 380],
      color: ['#fff3b0', '#ffd23f', '#ff9f1c', '#ff5a1f', '#ff2a00'],
      size: [2, 5],
      life: [0.3, 0.8],
    });
    this.chips.burst(x, y, {
      count: 10,
      speed: [40, 160],
      color: ['#3a2a24', '#5a3a2a', '#1c1410'],
      size: [3, 6],
      life: [0.6, 1.2],
      vy: -80,
    });
    this.play('boom', SOUNDS.boom(x));
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const row = brick.row + dr;
        const col = brick.col + dc;
        if (row < 0 || row >= GRID_ROWS || col < 0 || col >= COLS) continue;
        const neighbour = this.grid[row * COLS + col];
        if (!neighbour || neighbour.kind === 'metal') continue;
        neighbour.hits = 0;
        this.destroy(neighbour, true);
      }
    }
  }

  private fire(): void {
    this.cooldown = LASER_COOLDOWN;
    const gap = this.paddleW / 2 - 9.5;
    this.bolts.push({ x: this.paddleX - gap, y: PADDLE_Y - 8 });
    this.bolts.push({ x: this.paddleX + gap, y: PADDLE_Y - 8 });
    this.play('laser', SOUNDS.laser());
  }

  private moveBolts(dt: number): void {
    let kept = 0;
    for (const bolt of this.bolts) {
      bolt.y -= LASER_SPEED * dt;
      const brick = this.brickAt(bolt.x, bolt.y);
      if (brick || bolt.y < WALL) {
        if (brick) this.hitBrick(brick, bolt);
        this.sparks.burst(bolt.x, bolt.y, {
          count: 5,
          speed: [40, 150],
          color: ['#ffd0d0', '#ff4d4d'],
          angle: Math.PI / 2,
          spread: 2.4,
          size: [1.2, 2.2],
          life: [0.12, 0.3],
        });
        continue;
      }
      this.bolts[kept++] = bolt;
    }
    this.bolts.length = kept;
  }

  private moveCapsules(dt: number): void {
    let kept = 0;
    for (const capsule of this.capsules) {
      capsule.y += CAPSULE_SPEED * dt;
      const caught =
        Math.abs(capsule.x - this.paddleX) < this.paddleW / 2 + CAPSULE_W / 2 - 4 &&
        capsule.y + CAPSULE_H / 2 >= PADDLE_Y &&
        capsule.y - CAPSULE_H / 2 <= PADDLE_Y + PADDLE_H;
      if (caught) this.collect(capsule);
      else if (capsule.y < HEIGHT + CAPSULE_H) this.capsules[kept++] = capsule;
    }
    this.capsules.length = kept;
  }

  private collect(capsule: Capsule): void {
    const style = POWERS[capsule.type];
    this.addScore(100);
    this.texts.add(capsule.x, PADDLE_Y - 18, style.label, style.color);
    this.sparks.burst(capsule.x, PADDLE_Y, {
      count: 18,
      speed: [40, 180],
      color: ['#ffffff', style.color],
      angle: -Math.PI / 2,
      spread: 2.4,
      size: [1.5, 3],
      life: [0.3, 0.6],
    });
    this.play('power', SOUNDS.power());
    if (capsule.type === 'multi') this.split();
    else if (capsule.type === 'life') this.lives.set(Math.min(MAX_LIVES, this.lives.value + 1));
    else this.timers[capsule.type] = style.duration;
  }

  /** Every ball in flight becomes three. */
  private split(): void {
    for (const ball of this.balls) if (ball.stuck) this.launch(ball);
    for (const ball of [...this.balls]) {
      for (const turn of [-0.42, 0.42]) {
        if (this.balls.length >= MAX_BALLS) return;
        const cos = Math.cos(turn);
        const sin = Math.sin(turn);
        this.balls.push(
          makeBall(ball.x, ball.y, ball.vx * cos - ball.vy * sin, ball.vx * sin + ball.vy * cos),
        );
      }
    }
  }

  private addScore(points: number): void {
    this.score.set(this.score.value + points);
    if (this.score.value < this.nextLife) return;
    this.nextLife += EXTRA_LIFE_EVERY;
    this.lives.set(Math.min(MAX_LIVES, this.lives.value + 1));
    this.texts.add(this.paddleX, PADDLE_Y - 34, 'Extra Life!', '#ff9ccb');
    this.play('oneUp', SOUNDS.oneUp());
  }

  private loseLife(x: number): void {
    this.phase = 'lost';
    this.phaseTime = 1.3;
    this.lives.set(Math.max(0, this.lives.value - 1));
    this.shake.add(9);
    this.capsules = [];
    this.bolts = [];
    this.timers = blankTimers();
    this.sparks.burst(x, HEIGHT - 4, {
      count: 30,
      speed: [80, 320],
      color: ['#ffffff', '#9ad8ff', '#ff5a5a'],
      angle: -Math.PI / 2,
      spread: 1.6,
      size: [1.5, 3.5],
      life: [0.3, 0.8],
    });
    this.play('lose', SOUNDS.lose());
  }

  private clearLevel(): void {
    this.phase = 'clearing';
    this.phaseTime = CLEAR_TIME;
    this.fireworkTime = 0;
    this.capsules = [];
    this.bolts = [];
    const bonus = 1000 * this.level.value;
    this.bonus.set(bonus);
    this.addScore(bonus);
    this.play('clear', SOUNDS.clear());
  }

  /** Fireworks while "Level Clear" is up, then on to the next screen. */
  private celebrate(dt: number): void {
    this.phaseTime -= dt;
    this.fireworkTime -= dt;
    if (this.fireworkTime <= 0 && this.phaseTime > 0.4) {
      this.fireworkTime = 0.22;
      const x = rand(WALL + 60, WIDTH - WALL - 60);
      const y = rand(WALL + 50, HEIGHT * 0.5);
      this.sparks.burst(x, y, {
        count: 46,
        speed: [40, 230],
        color: pick(FIREWORKS),
        size: [1.5, 3],
        life: [0.6, 1.2],
      });
      this.options.sound.play(SOUNDS.firework());
    }
    if (this.phaseTime <= 0) this.status.set('cleared');
  }

  /** Plays a sound unless the same one only just played (many balls, a chain of blasts). */
  private play(name: SoundName, tones: Tone[]): void {
    const last = this.lastSound.get(name) ?? -1;
    if (this.time - last < 0.035) return;
    this.lastSound.set(name, this.time);
    this.options.sound.play(tones);
  }

  render(ctx: CanvasRenderingContext2D, alpha: number): void {
    ctx.save();
    this.shake.apply(ctx);
    this.backgrounds[(this.level.value - 1) % this.backgrounds.length]?.draw(ctx);
    this.brickLayer.draw(ctx);
    this.drawBrickLights(ctx);
    for (const capsule of this.capsules) {
      drawCapsule(ctx, capsule.x, capsule.y, capsule.type, this.time + capsule.x);
    }
    drawBolts(ctx, this.bolts);
    drawBlasts(ctx, this.blasts);
    if (this.phase !== 'lost') this.drawBalls(ctx, alpha);
    drawPaddle(
      ctx,
      lerp(this.paddlePrev, this.paddleX, alpha),
      PADDLE_Y + this.bump * 2.5,
      this.paddleW,
      {
        laser: this.timers.laser > 0,
        catching: this.timers.catch > 0,
        time: this.time,
      },
    );
    this.chips.draw(ctx);
    this.sparks.draw(ctx);
    this.texts.draw(ctx);
    ctx.restore();

    drawTimers(ctx, this.timers, this.time);
    if (this.phase === 'clearing') {
      const grow = Math.min(1, (CLEAR_TIME - this.phaseTime) * 4);
      drawBanner(ctx, { kind: 'clear', bonus: this.bonus.value, grow });
    } else if (this.phase === 'play') {
      drawBanner(ctx, {
        kind: 'intro',
        level: this.level.value,
        name: this.levelName,
        fade: Math.min(1, this.intro / 0.4),
        hint: this.serving && Math.floor(this.time * 1.6) % 2 === 0,
      });
    } else {
      // A life lost: the screen flashes red.
      ctx.fillStyle = `rgb(220 30 40 / ${Math.max(0, this.phaseTime - 0.8) * 0.5})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  /** Explosive bricks' warning lights, and bricks flashing from a hit. */
  private drawBrickLights(ctx: CanvasRenderingContext2D): void {
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const brick of this.bricks) {
      if (brick.kind !== 'explosive') continue;
      const x = brick.x + BRICK_W / 2;
      const y = brick.y + BRICK_H / 2 - 0.5;
      ctx.globalAlpha = pulse;
      this.emberSprite.draw(ctx, x - EMBER_SPRITE / 2, y - EMBER_SPRITE / 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    for (const flash of this.flashes) {
      ctx.globalAlpha = (flash.left / 0.12) * 0.55;
      ctx.fillRect(flash.brick.x + 1, flash.brick.y + 1, BRICK_W - 2, BRICK_H - 2);
    }
    ctx.restore();
  }

  private drawBalls(ctx: CanvasRenderingContext2D, alpha: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = this.timers.slow > 0 ? '#ffb23e' : '#5ab8ff';
    for (const ball of this.balls) {
      for (let k = 0; k < ball.trailCount; k++) {
        const i = (ball.trailHead - 1 - k + TRAIL) % TRAIL;
        const t = 1 - k / TRAIL;
        ctx.globalAlpha = 0.3 * t;
        ctx.beginPath();
        ctx.arc(
          ball.trail[i * 2] ?? 0,
          ball.trail[i * 2 + 1] ?? 0,
          BALL_R * (0.3 + 0.6 * t),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const ball of this.balls) {
      const x = lerp(ball.px, ball.x, alpha);
      const y = lerp(ball.py, ball.y, alpha);
      this.glowSprite.draw(ctx, x - GLOW_SPRITE / 2, y - GLOW_SPRITE / 2);
    }
    ctx.restore();
    for (const ball of this.balls) {
      const x = lerp(ball.px, ball.x, alpha);
      const y = lerp(ball.py, ball.y, alpha);
      this.ballSprite.draw(ctx, x - BALL_SPRITE / 2, y - BALL_SPRITE / 2);
    }
  }
}

function makeBall(x: number, y: number, vx: number, vy: number): Ball {
  return {
    x,
    y,
    px: x,
    py: y,
    vx,
    vy,
    stuck: false,
    offset: 0,
    held: 0,
    trail: new Float32Array(TRAIL * 2),
    trailHead: 0,
    trailCount: 0,
  };
}
