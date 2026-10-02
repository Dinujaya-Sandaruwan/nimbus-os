/**
 * Maze Muncher: guide the Muncher round a neon maze eating every pellet
 * while four chasers hunt it. A power pellet turns the tables for a few
 * seconds. The Muncher glides tile to tile and can cut corners; the
 * chasers follow the rules in chasers.ts.
 */
import {
  FloatingText,
  Layer,
  Particles,
  Shake,
  Signal,
  type CanvasGame,
  type GameSound,
  type Input,
} from '../engine';
import { Chaser, DX, DY, WRAP, reverse, type Dir } from './chasers';
import {
  CHASERS,
  CHASER_POINTS,
  EXTRA_LIFE_AT,
  FRUITS,
  FRUIT_AT,
  FRUIT_TIME,
  BASE_SPEED,
  PELLET_POINTS,
  POWER_POINTS,
  RETRY_RELEASE,
  START_LIVES,
  levelSpec,
  type LevelSpec,
} from './levels';
import {
  COLS,
  DOOR_X,
  FLASH_PALETTE,
  FOOTER,
  FRUIT_Y,
  HALF,
  PALETTES,
  ROWS,
  START_X,
  START_Y,
  TILE,
  TUNNEL_ROW,
  freshPellets,
  heroCanEnter,
  inTunnel,
  paintMaze,
} from './maze';
import {
  Ambience,
  JINGLE_TIME,
  playChomp,
  playClear,
  playDeath,
  playEatChaser,
  playExtraLife,
  playFruit,
  playJingle,
  playPower,
} from './sounds';
import {
  SCARED,
  SCARED_FLASH,
  chaserSprites,
  drawChaserBody,
  drawEyes,
  drawFruit,
  drawHero,
  drawPowerPellet,
  type ChaserSprites,
} from './sprites';

export type Status = 'ready' | 'playing' | 'paused' | 'over';

/**
 * Within a life: `ready` before the off, `play`, a pause on eating a
 * chaser (`bite`), `caught` then `dying`, and `clear` once the maze is
 * empty.
 */
export type Phase = 'ready' | 'play' | 'bite' | 'caught' | 'dying' | 'clear';

const TURNS: [string[], Dir][] = [
  [['ArrowRight', 'KeyD'], 0],
  [['ArrowDown', 'KeyS'], 1],
  [['ArrowLeft', 'KeyA'], 2],
  [['ArrowUp', 'KeyW'], 3],
];

/** How far short of or past a tile's centre the Muncher may turn. */
const CORNER = 5;
const READY_TIME = 2;
const BITE_TIME = 0.7;
const CAUGHT_TIME = 0.9;
const DYING_TIME = 1.1;
const AFTER_DEATH = 0.8;
const CLEAR_PAUSE = 1;
const CLEAR_FLASH = 1.8;
/** Seconds a pellet or power pellet holds the Muncher up. */
const PELLET_STALL = 1 / 60;
const POWER_STALL = 3 / 60;

const HOMES = [DOOR_X, DOOR_X, 12 * TILE, 16 * TILE];

export interface Hero {
  x: number;
  y: number;
  dir: Dir;
  /** The way the player last asked for, taken as soon as it opens up. */
  want: Dir;
  stall: number;
  /** Distance travelled, which works the mouth. */
  chomp: number;
}

export interface MazeChaseOptions {
  sound: GameSound;
}

export class MazeChaseGame implements CanvasGame {
  readonly width = COLS * TILE;
  readonly height = ROWS * TILE + FOOTER;
  readonly step = 1 / 120;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly level = new Signal(1);
  readonly lives = new Signal(START_LIVES);

  private phase: Phase = 'ready';
  private phaseTime = 0;
  private readyTime = READY_TIME;
  private time = 0;
  private spec: LevelSpec = levelSpec(1);

  private pellets = freshPellets();
  private total = 0;
  private left = 0;
  private eatenCount = 0;
  private second = false;

  private readonly hero: Hero = { x: 0, y: 0, dir: 2, want: 2, stall: 0, chomp: 0 };
  private readonly chasers = CHASERS.map((kind, i) => new Chaser(kind, i, HOMES[i] ?? DOOR_X));
  private readonly sprites: ChaserSprites[] = CHASERS.map(chaserSprites);

  private modeIndex = 0;
  private modeTime = 0;
  private frightLeft = 0;
  /** Chasers eaten on the current power pellet. */
  private chain = 0;
  /** After a life is lost, the pen empties on a shared pellet tally. */
  private sharedRelease = false;
  private sharedDots = 0;
  private idle = 0;
  private fruit: { kind: number; left: number } | null = null;
  private extraLife = false;
  private sparkled = false;
  /** The chaser just eaten; it and the Muncher hide while its points show. */
  private bitten: Chaser | null = null;

  private readonly particles = new Particles({ drag: 3, glow: true, max: 400 });
  private readonly texts = new FloatingText('900 12px system-ui, sans-serif', 1);
  private readonly shake = new Shake();
  private readonly ambience: Ambience;
  private readonly mazes = PALETTES.map(
    (palette) => new Layer(this.width, this.height, (ctx) => paintMaze(ctx, palette)),
  );
  private readonly flash = new Layer(this.width, this.height, (ctx) =>
    paintMaze(ctx, FLASH_PALETTE),
  );

  constructor(private readonly options: MazeChaseOptions) {
    this.ambience = new Ambience(options.sound);
    this.newGame();
  }

  /** Starts a new game. */
  start(): void {
    this.newGame();
    this.readyTime = Math.max(READY_TIME, JINGLE_TIME + 0.3);
    playJingle(this.options.sound);
    this.status.set('playing');
  }

  pause(): void {
    if (this.status.value !== 'playing') return;
    this.ambience.stop();
    this.status.set('paused');
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  // Read-only views, for a computer player.

  get stage(): Phase {
    return this.phase;
  }

  get muncher(): Readonly<Hero> {
    return this.hero;
  }

  get pack(): readonly Readonly<Chaser>[] {
    return this.chasers;
  }

  /** Each tile's pellet, at `row * COLS + col`: 0 none, 1 pellet, 2 power pellet. */
  get pelletAt(): ArrayLike<number> {
    return this.pellets;
  }

  /** Seconds the chasers stay frightened. */
  get frightened(): number {
    return this.frightLeft;
  }

  get rules(): Readonly<LevelSpec> {
    return this.spec;
  }

  get fruitOut(): boolean {
    return this.fruit !== null;
  }

  /** Whether the chasers are scattering to their corners rather than chasing. */
  get scatter(): boolean {
    return this.scattering;
  }

  /** Seconds before the chasers next switch between scattering and chasing. */
  get modeLeft(): number {
    const length = this.spec.modes[this.modeIndex];
    return length === undefined ? Infinity : length - this.modeTime;
  }

  /** Silences the game when it closes. */
  dispose(): void {
    this.ambience.stop();
  }

  private newGame(): void {
    this.score.set(0);
    this.lives.set(START_LIVES);
    this.extraLife = false;
    this.startLevel(1);
  }

  private startLevel(level: number): void {
    this.level.set(level);
    this.spec = levelSpec(level);
    this.pellets = freshPellets();
    this.total = this.pellets.reduce((sum, p) => sum + (p ? 1 : 0), 0);
    this.left = this.total;
    this.eatenCount = 0;
    this.sharedRelease = false;
    this.startLife();
  }

  private startLife(): void {
    const hero = this.hero;
    hero.x = START_X;
    hero.y = START_Y;
    hero.dir = 2;
    hero.want = 2;
    hero.stall = 0;
    hero.chomp = TILE / 4;
    for (const chaser of this.chasers) chaser.reset();
    this.modeIndex = 0;
    this.modeTime = 0;
    this.frightLeft = 0;
    this.chain = 0;
    this.sharedDots = 0;
    this.idle = 0;
    this.fruit = null;
    this.sparkled = false;
    this.phase = 'ready';
    this.phaseTime = 0;
    this.readyTime = READY_TIME;
    this.particles.clear();
    this.texts.clear();
    this.shake.reset();
  }

  update(dt: number, input: Input): void {
    this.time += dt;
    this.particles.update(dt);
    this.texts.update(dt);
    this.shake.update(dt);
    if (this.status.value !== 'playing') return;

    this.steer(input);
    this.phaseTime += dt;
    switch (this.phase) {
      case 'ready':
        if (this.phaseTime >= this.readyTime) this.setPhase('play');
        break;
      case 'play':
        this.play(dt);
        break;
      case 'bite':
        if (this.phaseTime >= BITE_TIME) this.setPhase('play');
        break;
      case 'caught':
        if (this.phaseTime >= CAUGHT_TIME) {
          this.setPhase('dying');
          playDeath(this.options.sound);
        }
        break;
      case 'dying':
        if (!this.sparkled && this.phaseTime >= DYING_TIME) this.sparkle();
        if (this.phaseTime >= DYING_TIME + AFTER_DEATH) this.loseLife();
        break;
      case 'clear':
        if (this.phaseTime >= CLEAR_PAUSE + CLEAR_FLASH) this.startLevel(this.level.value + 1);
        break;
    }

    const eyes = this.chasers.some((c) => c.state === 'eyes' || c.state === 'entering');
    this.ambience.update(
      this.phase !== 'play' && this.phase !== 'bite'
        ? null
        : eyes
          ? 'eyes'
          : this.frightLeft > 0
            ? 'fright'
            : 'siren',
      this.time,
      1 - this.left / this.total,
    );
  }

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }

  /** Arrow keys, or a click or tap on the side of the Muncher to go. */
  private steer(input: Input): void {
    for (const [codes, dir] of TURNS) if (input.pressed(...codes)) this.hero.want = dir;
    if (input.pointer.down) {
      const dx = input.pointer.x - this.hero.x;
      const dy = input.pointer.y - this.hero.y;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        this.hero.want = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3;
      }
    }
  }

  private play(dt: number): void {
    this.updateModes(dt);
    this.moveHero(dt);
    this.eat();
    if (this.phase !== 'play') return;
    this.updateFruit(dt);
    this.releaseWaiting(dt);
    for (const chaser of this.chasers) {
      chaser.move(this.chaserSpeed(chaser) * dt, () => this.target(chaser));
    }
    this.collide();
  }

  private get scattering(): boolean {
    return this.modeIndex < this.spec.modes.length && this.modeIndex % 2 === 0;
  }

  private updateModes(dt: number): void {
    if (this.frightLeft > 0) {
      // The scatter and chase clock stops while the chasers are frightened.
      this.frightLeft -= dt;
      if (this.frightLeft <= 0) {
        this.frightLeft = 0;
        for (const chaser of this.chasers) chaser.frightened = false;
      }
      return;
    }
    const length = this.spec.modes[this.modeIndex];
    if (length === undefined) return;
    this.modeTime += dt;
    if (this.modeTime >= length) {
      this.modeTime -= length;
      this.modeIndex++;
      for (const chaser of this.chasers) chaser.turnBack();
    }
  }

  private moveHero(dt: number): void {
    const hero = this.hero;
    if (hero.stall > 0) {
      hero.stall -= dt;
      return;
    }
    const speed = (this.frightLeft > 0 ? this.spec.heroFright : this.spec.hero) * BASE_SPEED;
    const dist = speed * TILE * dt;
    const col = Math.floor(hero.x / TILE);
    const row = Math.floor(hero.y / TILE);
    const cx = col * TILE + HALF;
    const cy = row * TILE + HALF;
    const horizontal = (dir: Dir) => DX[dir] !== 0;

    if (hero.want !== hero.dir) {
      if (hero.want === reverse(hero.dir)) {
        hero.dir = hero.want;
      } else if (heroCanEnter(col + DX[hero.want], row + DY[hero.want])) {
        const off = horizontal(hero.dir) ? Math.abs(hero.x - cx) : Math.abs(hero.y - cy);
        if (off <= CORNER) hero.dir = hero.want;
      }
    }

    // Cutting a corner: drift back onto the lane while moving on.
    if (horizontal(hero.dir)) hero.y = approach(hero.y, cy, dist);
    else hero.x = approach(hero.x, cx, dist);

    const sign = horizontal(hero.dir) ? DX[hero.dir] : DY[hero.dir];
    const from = horizontal(hero.dir) ? hero.x : hero.y;
    const center = horizontal(hero.dir) ? cx : cy;
    let to = from + sign * dist;
    // A wall ahead stops it at the centre of its tile.
    if (!heroCanEnter(col + DX[hero.dir], row + DY[hero.dir]) && (to - center) * sign > 0) {
      to = center;
    }
    hero.chomp += Math.abs(to - from);
    if (horizontal(hero.dir)) hero.x = to;
    else hero.y = to;

    if (row === TUNNEL_ROW) {
      if (hero.x < -HALF) hero.x += WRAP;
      else if (hero.x >= COLS * TILE + HALF) hero.x -= WRAP;
    }
  }

  private eat(): void {
    const hero = this.hero;
    const col = Math.floor(hero.x / TILE);
    const row = Math.floor(hero.y / TILE);
    if (col < 0 || col >= COLS) return;
    const index = row * COLS + col;
    const pellet = this.pellets[index];
    if (!pellet) return;

    this.pellets[index] = 0;
    this.left--;
    this.eatenCount++;
    this.idle = 0;
    this.second = !this.second;
    playChomp(this.options.sound, this.second);
    if (pellet === 2) {
      hero.stall = POWER_STALL;
      this.addScore(POWER_POINTS);
      this.frighten();
      this.particles.burst(hero.x, hero.y, {
        count: 18,
        speed: [30, 110],
        color: ['#ffe2c4', '#ffb27a', '#ffffff'],
        size: [1.5, 3],
        life: [0.3, 0.7],
      });
    } else {
      hero.stall = PELLET_STALL;
      this.addScore(PELLET_POINTS);
    }
    this.countForRelease();
    if (FRUIT_AT.includes(this.eatenCount)) {
      this.fruit = { kind: this.spec.fruit, left: FRUIT_TIME + Math.random() * 0.5 };
    }
    if (this.left === 0) {
      this.setPhase('clear');
      this.frightLeft = 0;
      this.fruit = null;
      playClear(this.options.sound);
    }
  }

  private addScore(points: number): void {
    this.score.set(this.score.value + points);
    if (!this.extraLife && this.score.value >= EXTRA_LIFE_AT) {
      this.extraLife = true;
      this.lives.set(this.lives.value + 1);
      playExtraLife(this.options.sound);
    }
  }

  /** A power pellet: the chasers turn round and, for a while, flee. */
  private frighten(): void {
    this.chain = 0;
    this.frightLeft = this.spec.frightTime;
    for (const chaser of this.chasers) {
      chaser.turnBack();
      if (this.spec.frightTime > 0 && chaser.state !== 'eyes' && chaser.state !== 'entering') {
        chaser.frightened = true;
      }
    }
    playPower(this.options.sound);
  }

  private countForRelease(): void {
    if (this.sharedRelease) {
      this.sharedDots++;
      RETRY_RELEASE.forEach((count, i) => {
        if (this.sharedDots === count) this.chasers[i + 1]?.release();
      });
      if (this.sharedDots >= RETRY_RELEASE[2]) this.sharedRelease = false;
      return;
    }
    const waiting = this.chasers.find((c) => c.state === 'pen');
    if (waiting) waiting.dots++;
  }

  /** Lets the next chaser out once enough pellets are eaten, or none for a while. */
  private releaseWaiting(dt: number): void {
    this.idle += dt;
    const waiting = this.chasers.find((c) => c.state === 'pen');
    if (!waiting) return;
    const limit = this.spec.release[waiting.index - 1] ?? 0;
    if (this.idle >= this.spec.idleRelease) {
      this.idle = 0;
      waiting.release();
    } else if (!this.sharedRelease && waiting.dots >= limit) {
      waiting.release();
    }
  }

  private updateFruit(dt: number): void {
    const fruit = this.fruit;
    if (!fruit) return;
    fruit.left -= dt;
    if (fruit.left <= 0) {
      this.fruit = null;
      return;
    }
    if (Math.abs(this.hero.x - DOOR_X) < 10 && Math.abs(this.hero.y - FRUIT_Y) < 8) {
      const points = FRUITS[fruit.kind]?.points ?? 100;
      this.fruit = null;
      this.addScore(points);
      this.texts.add(DOOR_X, FRUIT_Y - 4, points.toLocaleString(), '#ffb3ec');
      this.particles.burst(DOOR_X, FRUIT_Y, {
        count: 26,
        speed: [40, 160],
        color: ['#ffffff', '#ffe082', '#ff9ad5', '#9be7ff'],
        size: [1.5, 3.5],
      });
      playFruit(this.options.sound);
    }
  }

  private chaserSpeed(chaser: Chaser): number {
    const spec = this.spec;
    let speed: number;
    switch (chaser.state) {
      case 'eyes':
      case 'entering':
        speed = 2;
        break;
      case 'pen':
      case 'leaving':
        speed = 0.5;
        break;
      case 'active':
        if (inTunnel(chaser.col, chaser.row)) speed = spec.tunnel;
        else if (chaser.frightened) speed = spec.chaserFright;
        else speed = spec.chaser + this.hurry(chaser) * 0.05;
    }
    return speed * BASE_SPEED * TILE;
  }

  /** How much the leader has sped up as the maze empties: 0, 1 or 2. */
  private hurry(chaser: Chaser): number {
    if (chaser.index !== 0 || this.sharedRelease) return 0;
    const [first, second] = this.spec.hurry;
    return this.left <= second ? 2 : this.left <= first ? 1 : 0;
  }

  /** The tile a chaser is heading for. */
  private target(chaser: Chaser): readonly [number, number] {
    if (chaser.state === 'eyes') return [13, 11];
    const kind = chaser.kind;
    if (this.scattering && this.hurry(chaser) === 0) return kind.corner;
    const hero = this.hero;
    const col = Math.floor(hero.x / TILE);
    const row = Math.floor(hero.y / TILE);
    switch (kind.personality) {
      case 'hunter':
        return [col, row];
      case 'ambusher':
        return [col + DX[hero.dir] * 4, row + DY[hero.dir] * 4];
      case 'trickster': {
        const pivotX = col + DX[hero.dir] * 2;
        const pivotY = row + DY[hero.dir] * 2;
        const leader = this.chasers[0];
        if (!leader) return [pivotX, pivotY];
        return [pivotX * 2 - leader.col, pivotY * 2 - leader.row];
      }
      case 'wanderer': {
        const dx = chaser.col - col;
        const dy = chaser.row - row;
        return dx * dx + dy * dy > 64 ? [col, row] : kind.corner;
      }
    }
  }

  private collide(): void {
    const hero = this.hero;
    for (const chaser of this.chasers) {
      if (chaser.state !== 'active') continue;
      if (Math.abs(chaser.x - hero.x) >= 10 || Math.abs(chaser.y - hero.y) >= 10) continue;
      if (chaser.frightened) {
        this.eatChaser(chaser);
      } else {
        this.setPhase('caught');
        this.shake.add(4);
        return;
      }
    }
  }

  private eatChaser(chaser: Chaser): void {
    const points = CHASER_POINTS[Math.min(this.chain, CHASER_POINTS.length - 1)] ?? 200;
    this.chain++;
    this.addScore(points);
    this.texts.add(chaser.x, chaser.y, points.toLocaleString(), '#7ff3ff');
    this.particles.burst(chaser.x, chaser.y, {
      count: 22,
      speed: [40, 150],
      color: ['#6f7dff', '#2a3cff', '#ffffff', chaser.kind.color],
      size: [1.5, 3.5],
    });
    chaser.eaten();
    this.bitten = chaser;
    this.setPhase('bite');
    playEatChaser(this.options.sound);
  }

  private sparkle(): void {
    this.sparkled = true;
    this.particles.burst(this.hero.x, this.hero.y, {
      count: 40,
      speed: [30, 170],
      color: ['#fff7c2', '#ffe34d', '#ffffff', '#ffb000'],
      size: [1.2, 3.2],
      life: [0.4, 1],
    });
  }

  private loseLife(): void {
    const lives = this.lives.value - 1;
    this.lives.set(lives);
    if (lives <= 0) {
      this.ambience.stop();
      this.status.set('over');
      return;
    }
    this.startLife();
    this.sharedRelease = true;
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    this.shake.apply(ctx);
    const flashing =
      this.phase === 'clear' &&
      this.phaseTime > CLEAR_PAUSE &&
      Math.floor((this.phaseTime - CLEAR_PAUSE) / 0.2) % 2 === 0;
    const palette = (this.level.value - 1) % this.mazes.length;
    (flashing ? this.flash : this.mazes[palette])?.draw(ctx);

    this.drawPellets(ctx);
    if (this.fruit && (this.fruit.left > 2 || Math.floor(this.time * 8) % 2 === 0)) {
      drawFruit(ctx, this.fruit.kind, DOOR_X, FRUIT_Y + Math.sin(this.time * 3) * 1.2);
    }
    this.drawHero(ctx);
    this.drawChasers(ctx);
    this.particles.draw(ctx);
    this.texts.draw(ctx);
    this.drawMessage(ctx);
    ctx.restore();
    this.drawFooter(ctx);
  }

  private drawPellets(ctx: CanvasRenderingContext2D): void {
    // All the small ones as one shape: a soft halo, then the pellets.
    for (const [radius, color] of [
      [3.6, 'rgb(255 190 140 / 0.16)'],
      [1.9, '#ffe3cc'],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i < this.pellets.length; i++) {
        if (this.pellets[i] !== 1) continue;
        const x = (i % COLS) * TILE + HALF;
        const y = Math.floor(i / COLS) * TILE + HALF;
        ctx.moveTo(x + radius, y);
        ctx.arc(x, y, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    // Power pellets throb while the game runs.
    const pulse = this.phase === 'play' ? 0.55 + 0.45 * Math.abs(Math.sin(this.time * 5)) : 1;
    ctx.globalAlpha = pulse;
    for (let i = 0; i < this.pellets.length; i++) {
      if (this.pellets[i] !== 2) continue;
      drawPowerPellet(ctx, (i % COLS) * TILE + HALF, Math.floor(i / COLS) * TILE + HALF);
    }
    ctx.globalAlpha = 1;
  }

  private drawHero(ctx: CanvasRenderingContext2D): void {
    const hero = this.hero;
    if (this.phase === 'bite' || this.status.value === 'over') return;
    if (this.phase === 'dying') {
      // The mouth opens wider and wider until nothing is left.
      const t = Math.min(1, this.phaseTime / DYING_TIME);
      drawHero(ctx, hero.x, hero.y, 3, 0.2 + t * (Math.PI - 0.2));
      return;
    }
    const closed = this.phase === 'ready' || this.phase === 'clear';
    const open = closed ? 0 : 0.5 - 0.5 * Math.cos((hero.chomp / TILE) * Math.PI * 2);
    drawHero(ctx, hero.x, hero.y, hero.dir, 0.06 + open * 0.85);
  }

  private drawChasers(ctx: CanvasRenderingContext2D): void {
    if (this.phase === 'dying' || this.status.value === 'over') return;
    if (this.phase === 'clear' && this.phaseTime > CLEAR_PAUSE) return;
    const frame = Math.floor(this.time * 7) % 2;
    const flashAt = this.spec.flashes * 0.4;
    const white = this.frightLeft < flashAt && Math.floor(this.frightLeft / 0.2) % 2 === 0;
    // In reverse, so the hunter is drawn on top.
    for (let i = this.chasers.length - 1; i >= 0; i--) {
      const chaser = this.chasers[i];
      const sprites = this.sprites[i];
      if (!chaser || !sprites) continue;
      if (this.phase === 'bite' && chaser === this.bitten) continue;
      const { x, y } = chaser;
      if (chaser.state === 'eyes' || chaser.state === 'entering') {
        drawEyes(ctx, x, y, chaser.dir);
      } else if (chaser.frightened) {
        drawChaserBody(ctx, (white ? SCARED_FLASH : SCARED)[frame] ?? SCARED[0], x, y);
      } else {
        drawChaserBody(ctx, sprites.body[frame] ?? sprites.body[0], x, y);
        drawEyes(ctx, x, y, chaser.dir);
      }
    }
  }

  private drawMessage(ctx: CanvasRenderingContext2D): void {
    const over = this.status.value === 'over';
    if (this.phase !== 'ready' && !over) return;
    const text = over ? 'GAME  OVER' : 'READY!';
    ctx.font = '900 15px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.7)';
    ctx.strokeText(text, DOOR_X, FRUIT_Y);
    ctx.fillStyle = over ? '#ff4a5a' : '#ffe34d';
    ctx.fillText(text, DOOR_X, FRUIT_Y);
  }

  /** Spare lives on the left, and the fruit of recent levels on the right. */
  private drawFooter(ctx: CanvasRenderingContext2D): void {
    const y = ROWS * TILE + FOOTER / 2;
    const spare = Math.min(6, this.lives.value - (this.status.value === 'over' ? 0 : 1));
    for (let i = 0; i < spare; i++) drawHero(ctx, 22 + i * 26, y, 2, 0.6);
    const level = this.level.value;
    for (let l = level, i = 0; l >= 1 && i < 7; l--, i++) {
      drawFruit(ctx, levelSpec(l).fruit, this.width - 20 - i * 24, y - 1);
    }
  }
}

const approach = (value: number, to: number, step: number) =>
  Math.abs(to - value) <= step ? to : value + Math.sign(to - value) * step;
