/**
 * Snake: steer a growing snake around a lawn to eat apples without running
 * into the walls or itself. It moves cell by cell but is drawn gliding
 * between cells, and speeds up with every apple.
 */
import {
  FloatingText,
  Layer,
  Particles,
  Shake,
  Signal,
  randInt,
  type CanvasGame,
  type GameSound,
  type Input,
} from '../engine';

export const COLS = 24;
export const ROWS = 18;
const CELL = 24;

/** Seconds per move at the start, and at the fastest. */
const START_INTERVAL = 0.13;
const MIN_INTERVAL = 0.055;
const APPLE_POINTS = 10;
const BONUS_POINTS = 50;
/** Seconds a golden apple stays. */
const BONUS_TIME = 6;
/** Seconds between hitting something and Game Over. */
const DEATH_TIME = 1;

export type Status = 'ready' | 'playing' | 'paused' | 'over';

export interface Cell {
  x: number;
  y: number;
}

/** Right, down, left, up. */
export type Dir = 0 | 1 | 2 | 3;
const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;

const TURNS: [string[], Dir][] = [
  [['ArrowRight', 'KeyD'], 0],
  [['ArrowDown', 'KeyS'], 1],
  [['ArrowLeft', 'KeyA'], 2],
  [['ArrowUp', 'KeyW'], 3],
];

export interface SnakeOptions {
  /** The snake comes out the other side instead of hitting the edge. */
  wrap: boolean;
  sound: GameSound;
}

export class SnakeGame implements CanvasGame {
  readonly width = COLS * CELL;
  readonly height = ROWS * CELL;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly length = new Signal(3);

  private body: Cell[] = [];
  /** Where each segment was before the last move, to glide from. */
  private prev: Cell[] = [];
  private dir: Dir = 0;
  private queue: Dir[] = [];
  private grow = 0;
  private interval = START_INTERVAL;
  private timer = 0;
  private time = 0;
  private apple: Cell = { x: 0, y: 0 };
  private bonus: { cell: Cell; left: number } | null = null;
  private dying = 0;

  private readonly particles = new Particles({ gravity: 260, drag: 2.5 });
  private readonly texts = new FloatingText('800 15px system-ui, sans-serif');
  private readonly shake = new Shake();
  private readonly lawn = new Layer(this.width, this.height, paintLawn);

  constructor(private readonly options: SnakeOptions) {
    this.reset();
  }

  /** The snake, head first, for a computer player to read. */
  get snake(): readonly Readonly<Cell>[] {
    return this.body;
  }

  /** The way the snake last moved. */
  get heading(): Dir {
    return this.dir;
  }

  get food(): Readonly<Cell> {
    return this.apple;
  }

  /** The golden apple and its seconds left, while one is out. */
  get golden(): Readonly<{ cell: Readonly<Cell>; left: number }> | null {
    return this.bonus;
  }

  get wraps(): boolean {
    return this.options.wrap;
  }

  /** Starts a new game. */
  start(): void {
    this.reset();
    this.status.set('playing');
  }

  pause(): void {
    if (this.status.value === 'playing') this.status.set('paused');
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  private reset(): void {
    const y = Math.floor(ROWS / 2);
    this.body = [
      { x: 6, y },
      { x: 5, y },
      { x: 4, y },
    ];
    this.prev = this.body.map((cell) => ({ ...cell }));
    this.dir = 0;
    this.queue = [];
    this.grow = 0;
    this.interval = START_INTERVAL;
    this.timer = 0;
    this.bonus = null;
    this.dying = 0;
    this.particles.clear();
    this.texts.clear();
    this.shake.reset();
    this.score.set(0);
    this.length.set(this.body.length);
    this.apple = this.freeCell() ?? { x: 16, y };
  }

  update(dt: number, input: Input): void {
    this.time += dt;
    this.particles.update(dt);
    this.texts.update(dt);
    this.shake.update(dt);
    if (this.status.value !== 'playing') return;

    if (this.dying > 0) {
      this.dying -= dt;
      if (this.dying <= 0) this.status.set('over');
      return;
    }

    for (const [codes, dir] of TURNS) if (input.pressed(...codes)) this.turn(dir);

    if (this.bonus) {
      this.bonus.left -= dt;
      if (this.bonus.left <= 0) this.bonus = null;
    }

    this.timer += dt;
    while (this.timer >= this.interval && this.dying === 0) {
      this.timer -= this.interval;
      this.move();
    }
  }

  /** Queues a turn; two can wait, so quick taps are not lost. */
  private turn(dir: Dir): void {
    const last = this.queue.at(-1) ?? this.dir;
    if (dir === last || (dir + 2) % 4 === last || this.queue.length >= 2) return;
    this.queue.push(dir);
  }

  private move(): void {
    this.dir = this.queue.shift() ?? this.dir;
    const head = this.body[0];
    if (!head) return;
    let x = head.x + DX[this.dir];
    let y = head.y + DY[this.dir];
    if (this.options.wrap) {
      x = (x + COLS) % COLS;
      y = (y + ROWS) % ROWS;
    } else if (x < 0 || y < 0 || x >= COLS || y >= ROWS) {
      this.die();
      return;
    }
    // The tail moves out of the way unless the snake is growing.
    const solid = this.grow > 0 ? this.body.length : this.body.length - 1;
    if (this.body.some((cell, i) => i < solid && cell.x === x && cell.y === y)) {
      this.die();
      return;
    }

    this.prev = this.body.map((cell) => ({ ...cell }));
    this.body.unshift({ x, y });
    if (this.grow > 0) {
      this.grow--;
      const tail = this.prev.at(-1);
      if (tail) this.prev.push({ ...tail });
    } else {
      this.body.pop();
    }

    if (x === this.apple.x && y === this.apple.y) this.eatApple();
    else if (this.bonus?.cell.x === x && this.bonus.cell.y === y) this.eatBonus();
    this.length.set(this.body.length + this.grow);
  }

  private eatApple(): void {
    const { x, y } = this.apple;
    this.grow += 1;
    this.interval = Math.max(MIN_INTERVAL, this.interval * 0.975);
    this.score.set(this.score.value + APPLE_POINTS);
    this.burst(x, y, ['#ff4d4d', '#ff8a80', '#ffd6d1', '#c62828']);
    this.texts.add(center(x), center(y) - 10, `+${APPLE_POINTS}`);
    this.options.sound.play([
      { wave: 'square', freq: 520, to: 880, dur: 0.07, gain: 0.18 },
      { wave: 'triangle', freq: 1040, at: 0.05, dur: 0.08, gain: 0.15 },
    ]);
    this.apple = this.freeCell() ?? this.apple;
    if (!this.bonus && Math.random() < 0.2) {
      const cell = this.freeCell();
      if (cell) this.bonus = { cell, left: BONUS_TIME };
    }
  }

  private eatBonus(): void {
    if (!this.bonus) return;
    const { x, y } = this.bonus.cell;
    // Faster is worth more.
    const points = BONUS_POINTS + Math.round(this.bonus.left * 10);
    this.bonus = null;
    this.grow += 2;
    this.score.set(this.score.value + points);
    this.burst(x, y, ['#ffd54f', '#fff59d', '#ffb300', '#ffffff'], 26);
    this.texts.add(center(x), center(y) - 10, `+${points}`, '#ffe082');
    this.options.sound.play(
      [523, 659, 784, 1047].map((freq, i) => ({
        wave: 'square' as const,
        freq,
        at: i * 0.06,
        dur: 0.09,
        gain: 0.14,
      })),
    );
  }

  private die(): void {
    this.dying = DEATH_TIME;
    this.shake.add(7);
    const head = this.body[0];
    if (head) this.burst(head.x, head.y, ['#66bb6a', '#2e7d32', '#c5e1a5'], 22);
    this.options.sound.play([
      { wave: 'noise', freq: 1800, dur: 0.25, gain: 0.3 },
      { wave: 'sawtooth', freq: 330, to: 55, dur: 0.6, gain: 0.18 },
    ]);
  }

  private burst(x: number, y: number, colors: string[], count = 16): void {
    this.particles.burst(center(x), center(y), {
      count,
      speed: [40, 150],
      color: colors,
      size: [2, 4.5],
      life: [0.35, 0.8],
      vy: -60,
    });
  }

  /** A random cell nothing is on, or null when the lawn is full. */
  private freeCell(): Cell | null {
    const taken = new Set(this.body.map((cell) => cell.y * COLS + cell.x));
    taken.add(this.apple.y * COLS + this.apple.x);
    if (this.bonus) taken.add(this.bonus.cell.y * COLS + this.bonus.cell.x);
    const free: number[] = [];
    for (let i = 0; i < COLS * ROWS; i++) if (!taken.has(i)) free.push(i);
    const index = free[randInt(0, free.length - 1)];
    if (index === undefined) return null;
    return { x: index % COLS, y: Math.floor(index / COLS) };
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    this.shake.apply(ctx);
    this.lawn.draw(ctx);
    this.drawApple(ctx, this.apple, false);
    if (this.bonus) this.drawApple(ctx, this.bonus.cell, true);
    this.drawSnake(ctx);
    this.particles.draw(ctx);
    this.texts.draw(ctx);
    ctx.restore();

    if (this.dying > 0) {
      ctx.fillStyle = `rgb(200 30 30 / ${(0.25 * this.dying) / DEATH_TIME})`;
      ctx.fillRect(0, 0, this.width, this.height);
    }
  }

  private drawApple(ctx: CanvasRenderingContext2D, cell: Cell, golden: boolean): void {
    const x = center(cell.x);
    const y = center(cell.y);
    const bob = Math.sin(this.time * 4 + cell.x) * 0.06;
    const r = CELL * 0.36 * (1 + bob);
    // A golden apple blinks in its last two seconds.
    if (golden && this.bonus && this.bonus.left < 2 && Math.floor(this.time * 8) % 2 === 0) return;

    ctx.fillStyle = 'rgb(0 40 0 / 0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + r * 0.85, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    if (golden) {
      const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.2);
      glow.addColorStop(0, 'rgb(255 230 120 / 0.5)');
      glow.addColorStop(1, 'rgb(255 230 120 / 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
    }

    const skin = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    if (golden) {
      skin.addColorStop(0, '#fff8d0');
      skin.addColorStop(0.35, '#ffd54f');
      skin.addColorStop(1, '#c78a00');
    } else {
      skin.addColorStop(0, '#ff8a7a');
      skin.addColorStop(0.4, '#e53935');
      skin.addColorStop(1, '#8e0f12');
    }
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y + r * 0.05, r * 0.78, 0, Math.PI * 2);
    ctx.arc(x + r * 0.28, y + r * 0.05, r * 0.78, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgb(255 255 255 / 0.55)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.4, y - r * 0.3, r * 0.2, r * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.55);
    ctx.quadraticCurveTo(x + 1, y - r * 0.95, x + 3, y - r * 1.15);
    ctx.stroke();

    ctx.fillStyle = golden ? '#9ccc65' : '#43a047';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.42, y - r * 0.92, r * 0.34, r * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // A ring round the golden apple runs down with its time.
    if (golden && this.bonus) {
      ctx.strokeStyle = 'rgb(255 236 150 / 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const left = this.bonus.left / BONUS_TIME;
      ctx.arc(x, y, r * 1.45, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawSnake(ctx: CanvasRenderingContext2D): void {
    const t = this.dying > 0 ? 1 : Math.min(1, this.timer / this.interval);
    const n = this.body.length;
    const points = this.body.map((cell, i) => {
      const from = this.prev[i] ?? cell;
      // Wrapping round an edge jumps rather than gliding across the lawn.
      if (Math.abs(from.x - cell.x) > 1 || Math.abs(from.y - cell.y) > 1) {
        return { x: center(cell.x), y: center(cell.y) };
      }
      return {
        x: center(from.x + (cell.x - from.x) * t),
        y: center(from.y + (cell.y - from.y) * t),
      };
    });
    /** Thickness at segment i: full at the head, tapering to the tail. */
    const width = (i: number) => CELL * (0.8 - 0.38 * Math.pow(i / Math.max(1, n - 1), 1.6));

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const stroke = (extra: number, color: (i: number) => string, dx = 0, dy = 0, scale = 1) => {
      for (let i = n - 1; i > 0; i--) {
        const a = points[i];
        const b = points[i - 1];
        if (!a || !b) continue;
        if (Math.abs(a.x - b.x) > CELL * 1.5 || Math.abs(a.y - b.y) > CELL * 1.5) continue;
        ctx.strokeStyle = color(i);
        ctx.lineWidth = width(i) * scale + extra;
        ctx.beginPath();
        ctx.moveTo(a.x + dx, a.y + dy);
        ctx.lineTo(b.x + dx, b.y + dy);
        ctx.stroke();
      }
    };

    const dead = this.dying > 0;
    // Shadow, outline, banded scales, then a sheen along the back.
    stroke(0, () => 'rgb(0 40 0 / 0.25)', 3, 4);
    stroke(3, () => (dead ? '#3e4a3e' : '#1b5e20'));
    stroke(0, (i) => {
      if (dead) return i % 4 < 2 ? '#8a9a86' : '#7a8a76';
      return i % 4 < 2 ? '#66bb3a' : '#4f9e2c';
    });
    stroke(0, () => 'rgb(255 255 255 / 0.22)', -1.5, -2, 0.3);

    const head = points[0];
    if (!head) return;
    const w = width(0);
    ctx.fillStyle = dead ? '#8a9a86' : '#6fc441';
    ctx.strokeStyle = dead ? '#3e4a3e' : '#1b5e20';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(head.x, head.y, w * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    this.drawFace(ctx, head.x, head.y, w, dead);
  }

  private drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, dead: boolean) {
    const fx = DX[this.dir];
    const fy = DY[this.dir];
    const px = -fy;
    const py = fx;

    // A flick of the tongue every couple of seconds.
    const flick = (this.time % 2.2) / 0.25;
    if (!dead && flick < 1) {
      const reach = w * (0.55 + 0.35 * Math.sin(flick * Math.PI));
      const tipX = x + fx * reach;
      const tipY = y + fy * reach;
      ctx.strokeStyle = '#e53935';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + fx * w * 0.45, y + fy * w * 0.45);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX + (fx + px) * 3, tipY + (fy + py) * 3);
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX + (fx - px) * 3, tipY + (fy - py) * 3);
      ctx.stroke();
    }

    const blink = this.time % 3.4 < 0.12;
    for (const side of [-1, 1]) {
      const ex = x + fx * w * 0.14 + px * side * w * 0.26;
      const ey = y + fy * w * 0.14 + py * side * w * 0.26;
      if (dead) {
        ctx.strokeStyle = '#1a1a1a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ex - 2.5, ey - 2.5);
        ctx.lineTo(ex + 2.5, ey + 2.5);
        ctx.moveTo(ex + 2.5, ey - 2.5);
        ctx.lineTo(ex - 2.5, ey + 2.5);
        ctx.stroke();
      } else if (blink) {
        ctx.strokeStyle = '#1b5e20';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ex - px * 3, ey - py * 3);
        ctx.lineTo(ex + px * 3, ey + py * 3);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(ex, ey, w * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(ex + fx * 1.4, ey + fy * 1.4, w * 0.09, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.fillRect(ex + fx * 1.4 - 1.2, ey + fy * 1.4 - 1.6, 1.2, 1.2);
      }
    }
  }
}

const center = (cell: number) => (cell + 0.5) * CELL;

/** The lawn: two-tone mown stripes with blades of grass and a hedge edge. */
function paintLawn(ctx: CanvasRenderingContext2D): void {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#9ed35a' : '#94ca50';
      ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
    }
  }
  // Blades of grass, seeded so the lawn looks the same every time.
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.lineWidth = 1;
  for (let i = 0; i < 900; i++) {
    const x = random() * COLS * CELL;
    const y = random() * ROWS * CELL;
    ctx.strokeStyle = random() < 0.5 ? 'rgb(60 120 20 / 0.22)' : 'rgb(230 255 180 / 0.22)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 3, y - 2 - random() * 3);
    ctx.stroke();
  }
  // Soft light from the top left and a shaded border.
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, COLS * CELL * 1.1);
  light.addColorStop(0, 'rgb(255 255 220 / 0.12)');
  light.addColorStop(1, 'rgb(0 30 0 / 0.12)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);
  ctx.strokeStyle = 'rgb(20 60 10 / 0.35)';
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, COLS * CELL, ROWS * CELL);
}
