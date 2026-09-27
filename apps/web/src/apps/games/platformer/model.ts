/**
 * Cloud Hopper: guide Puff the cloud through four worlds to the flag at
 * the end of each, stomping critters, bumping blocks for coins and hearts
 * and hunting three hidden gems per level. Physics run at 120 steps a
 * second; the camera eases after the hero with a look-ahead.
 */
import {
  FloatingText,
  Particles,
  Shake,
  Signal,
  clamp,
  pick,
  rand,
  type CanvasGame,
  type GameSound,
  type Input,
} from '../engine';
import { MAX_FALL, spawnEnemy, spawnItem, updateEnemy, updateItem, type Item } from './actors';
import {
  HERO_H,
  HERO_W,
  MAX_HEARTS,
  RUN,
  fall,
  movePlatforms,
  moveHero,
  newHero,
  onSpikes,
  steer,
  type Hero,
  type HeroEvents,
} from './hero';
import { LEVELS, type LevelDef } from './levels';
import { renderGame } from './render';
import { SFX } from './sfx';
import { VIEW_H, VIEW_W, theme, type Theme } from './themes';
import { POLE_TILES, T, TILE, World, type Enemy, type Flag } from './world';

export type Status = 'ready' | 'playing' | 'paused' | 'clear' | 'over' | 'won';

/** What finishing a level earned. */
export interface Tally {
  name: string;
  coins: number;
  gems: number;
  gemTotal: number;
  time: number;
  timeBonus: number;
  gemBonus: number;
  flagBonus: number;
}

export interface Bump {
  col: number;
  row: number;
  t: number;
}

const START_LIVES = 3;
const INVULNERABLE = 1.5;
const COMBO = [100, 200, 400, 800, 1000, 2000, 4000, 8000];
const FIREWORKS = [
  ['#ff6a6a', '#ffd0d0'],
  ['#6affc0', '#d0fff0'],
  ['#ffe070', '#fff6c8'],
  ['#8ab4ff', '#e0ecff'],
];

type Phase = 'play' | 'dying' | 'goal';

const isLive = (item: Item) => !item.done;
const isBumping = (bump: Bump) => bump.t < 0.2;

export class PlatformerGame implements CanvasGame {
  readonly width = VIEW_W;
  readonly height = VIEW_H;
  readonly step = 1 / 120;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly coins = new Signal(0);
  readonly lives = new Signal(START_LIVES);
  /** Index into LEVELS. */
  readonly level = new Signal(0);
  readonly tally = new Signal<Tally | null>(null);

  world: World;
  look: Theme;
  hero: Hero = newHero();
  enemies: Enemy[] = [];
  items: Item[] = [];
  bumps: Bump[] = [];
  phase: Phase = 'play';
  checkpoint: Flag | null = null;
  camX = 0;
  camY = 0;
  prevCamX = 0;
  prevCamY = 0;
  /** Seconds on the clock, and the animation clock. */
  timeLeft = 0;
  clock = 0;
  /** Seconds the level's name stays up. */
  banner = 0;
  gemsFound = 0;
  /** The spring last bounced on, and how long ago. */
  spring = { col: -1, row: -1, t: 1 };
  /** How far the goal flag's cloth has slid down the pole. */
  flagDrop = 0;

  readonly dust = new Particles({ gravity: -30, drag: 4, max: 160 });
  readonly debris = new Particles({ gravity: 900, max: 160 });
  readonly sparks = new Particles({ gravity: 60, drag: 2, max: 400, glow: true });
  readonly floaters = new FloatingText('700 8px system-ui, sans-serif', 0.8);
  readonly shake = new Shake();

  private levelCoins = 0;
  private flagBonus = 0;
  private lookAhead = 0;
  private combo = 0;
  private hurried = false;
  private phaseTime = 0;
  private goalStage: 'slide' | 'walk' | 'done' = 'slide';
  private grabY = 0;
  private dustTimer = 0;
  private readonly events: HeroEvents = {
    bump: (col, row) => this.bump(col, row),
    spring: (col, row) => {
      this.combo = 0;
      this.spring = { col, row, t: 0 };
      this.sound.play(SFX.spring);
    },
  };

  constructor(private readonly sound: GameSound) {
    this.world = new World(levelDef(0));
    this.look = theme(this.world.theme);
    this.resetLevelState();
  }

  /** A new game from level `index`. */
  start(index = 0): void {
    this.score.set(0);
    this.coins.set(0);
    this.lives.set(START_LIVES);
    this.enter(clamp(index, 0, LEVELS.length - 1));
  }

  nextLevel(): void {
    if (this.status.value === 'clear') this.enter(this.level.value + 1);
  }

  pause(): void {
    if (this.status.value === 'playing') this.status.set('paused');
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  get levelName(): string {
    return levelDef(this.level.value).name;
  }

  private get running(): boolean {
    return this.status.value === 'playing';
  }

  private enter(index: number): void {
    this.level.set(index);
    this.world = new World(levelDef(index));
    this.look = theme(this.world.theme);
    this.checkpoint = null;
    this.gemsFound = 0;
    this.levelCoins = 0;
    this.tally.set(null);
    this.resetLevelState();
    this.status.set('playing');
  }

  /** Puts everything back for a fresh attempt at the current level. */
  private resetLevelState(): void {
    const { world } = this;
    this.enemies = world.spawns.map(spawnEnemy);
    this.items = [];
    this.bumps = [];
    for (const p of world.platforms) {
      Object.assign(p, { x: p.homeX, y: p.homeY, prevX: p.homeX, prevY: p.homeY });
      Object.assign(p, { phase: 0, dx: 0, dy: 0 });
    }
    const at = this.checkpoint ?? world.start;
    this.hero = newHero();
    this.hero.x = this.hero.prevX = at.col * TILE + (TILE - HERO_W) / 2;
    this.hero.y = this.hero.prevY = (at.row + 1) * TILE - HERO_H;
    this.phase = 'play';
    this.phaseTime = 0;
    this.flagDrop = 0;
    this.combo = 0;
    this.timeLeft = levelDef(this.level.value).time;
    this.hurried = false;
    this.banner = 2.4;
    this.lookAhead = 0;
    this.dust.clear();
    this.debris.clear();
    this.sparks.clear();
    this.floaters.clear();
    this.shake.reset();
    this.updateCamera(1, true);
  }

  update(dt: number, input: Input): void {
    if (this.status.value !== 'playing') return;
    const hero = this.hero;
    hero.prevX = hero.x;
    hero.prevY = hero.y;
    this.prevCamX = this.camX;
    this.prevCamY = this.camY;
    this.clock += dt;
    this.banner -= dt;
    this.spring.t += dt;
    this.phaseTime += dt;

    movePlatforms(this.world, dt);
    if (this.phase === 'play') this.play(dt, input);
    else if (this.phase === 'dying') this.dying(dt);
    else this.goal(dt);
    // Finishing the level or losing the last life ends play mid-step.
    if (!this.running) return;

    const heroX = hero.x + HERO_W / 2;
    for (const e of this.enemies) {
      updateEnemy(this.world, e, dt, heroX, this.camX, this.camX + VIEW_W);
    }
    for (const item of this.items) updateItem(this.world, item, dt);
    if (this.phase === 'play') this.touch();
    compact(this.items, isLive);
    for (const bump of this.bumps) bump.t += dt;
    compact(this.bumps, isBumping);
    this.ambience();

    this.dust.update(dt);
    this.debris.update(dt);
    this.sparks.update(dt);
    this.floaters.update(dt);
    this.shake.update(dt);
    if (this.phase !== 'dying') this.updateCamera(dt);
  }

  render(ctx: CanvasRenderingContext2D, alpha = 1): void {
    renderGame(ctx, this, alpha);
  }

  private play(dt: number, input: Input): void {
    const hero = this.hero;
    const world = this.world;
    const start = steer(world, hero, input, dt);
    if (start === 'jump') {
      this.sound.play(SFX.jump);
      this.puff(hero.x + HERO_W / 2, hero.y + HERO_H, 4);
    }

    const wasGrounded = hero.grounded;
    const falling = hero.vy;
    moveHero(world, hero, dt, this.events);
    if (hero.grounded && !wasGrounded) {
      this.combo = 0;
      if (falling > 220) this.puff(hero.x + HERO_W / 2, hero.y + HERO_H, 5);
    }

    // Animation and dust.
    hero.stride += (Math.abs(hero.vx) * dt) / 7;
    hero.idle = hero.grounded && Math.abs(hero.vx) < 5 ? hero.idle + dt : 0;
    this.dustTimer -= dt;
    if (hero.grounded && this.dustTimer <= 0 && (hero.skid || Math.abs(hero.vx) > RUN - 10)) {
      this.dustTimer = hero.skid ? 0.05 : 0.14;
      this.puff(hero.x + HERO_W / 2 - hero.facing * 4, hero.y + HERO_H, 1);
    }

    // The clock.
    this.timeLeft -= dt;
    if (!this.hurried && this.timeLeft < 60) {
      this.hurried = true;
      this.sound.play(SFX.hurry);
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.die();
      return;
    }

    // Hazards: water or lava, falling out of the world, and spikes.
    const cx = hero.x + HERO_W / 2;
    const feet = hero.y + HERO_H;
    if (world.at(Math.floor(cx / TILE), Math.floor((feet - 5) / TILE)) === T.LIQUID) {
      this.splash(cx, feet);
      this.die();
      return;
    }
    if (feet > world.height + 8) {
      this.die();
      return;
    }
    if (onSpikes(world, hero)) this.hurt(cx + hero.facing, true);

    this.reachFlags();
  }

  // Blocks and pickups.

  /** The hero's head hit the block at (col, row). */
  private bump(col: number, row: number): void {
    const world = this.world;
    const tile = world.at(col, row);
    const x = col * TILE + TILE / 2;
    const y = row * TILE;
    if (tile === T.COIN_BLOCK || tile === T.HEART_BLOCK) {
      world.set(col, row, T.USED);
      this.bumps.push({ col, row, t: 0 });
      if (tile === T.COIN_BLOCK) {
        this.items.push(spawnItem('coin', col, row));
        this.addCoin(x, y - 12, 200);
      } else {
        this.items.push(spawnItem('heart', col, row));
        this.sound.play(SFX.sprout);
      }
    } else if (tile === T.BRICK) {
      world.set(col, row, T.EMPTY);
      this.debris.burst(x, y + 8, {
        count: 12,
        speed: [60, 160],
        angle: -Math.PI / 2,
        spread: Math.PI * 0.9,
        vy: -120,
        color: this.look.debris,
        size: [2, 4],
        life: [0.6, 1],
      });
      this.addScore(50);
      this.shake.add(1.5);
      this.sound.play(SFX.brick);
    } else {
      this.bumps.push({ col, row, t: 0 });
      this.sound.play(SFX.bump);
    }
    // Whatever sat on the block is thrown up.
    for (const e of this.enemies) {
      if (e.state !== 'alive' || e.kind === 'flyer') continue;
      const onTop = Math.abs(e.y + e.h - y) <= 3;
      if (onTop && e.x + e.w > col * TILE && e.x < (col + 1) * TILE) {
        this.knock(e, x < e.x + e.w / 2 ? 1 : -1);
      }
    }
    if (world.at(col, row - 1) === T.COIN) {
      world.set(col, row - 1, T.EMPTY);
      this.addCoin(x, y - 8);
    }
  }

  private addScore(points: number): void {
    this.score.set(this.score.value + points);
  }

  private addCoin(x: number, y: number, points = 100): void {
    this.addScore(points);
    this.levelCoins++;
    const coins = this.coins.value + 1;
    this.sparks.burst(x, y, {
      count: 6,
      speed: [20, 60],
      color: ['#fff6b0', '#ffd23a'],
      size: [1, 2],
    });
    if (coins >= 100) {
      this.coins.set(coins - 100);
      this.lives.set(this.lives.value + 1);
      this.floaters.add(x, y - 6, '1UP', '#8aff8a');
      this.sound.play(SFX.oneUp);
    } else {
      this.coins.set(coins);
      this.sound.play(SFX.coin);
    }
  }

  /** Coins, gems, items and enemies the hero is touching. */
  private touch(): void {
    const hero = this.hero;
    const world = this.world;
    const left = Math.floor(hero.x / TILE);
    const right = Math.floor((hero.x + HERO_W - 0.01) / TILE);
    const top = Math.floor(hero.y / TILE);
    const bottom = Math.floor((hero.y + HERO_H - 0.01) / TILE);
    for (let row = top; row <= bottom; row++) {
      for (let col = left; col <= right; col++) {
        const tile = world.at(col, row);
        if (tile !== T.COIN && tile !== T.GEM) continue;
        world.set(col, row, T.EMPTY);
        const x = col * TILE + TILE / 2;
        const y = row * TILE + TILE / 2;
        if (tile === T.COIN) {
          this.addCoin(x, y);
          continue;
        }
        this.gemsFound++;
        this.addScore(1000);
        this.floaters.add(x, y - 8, '1000', '#f3c6ff');
        this.glitter(x, y, 18, ['#ffffff', '#f3c6ff', '#b44fd0']);
        this.sound.play(SFX.gem);
      }
    }

    for (const item of this.items) {
      if (item.kind !== 'heart' || item.t < 0.5 || !touching(hero, item)) continue;
      item.done = true;
      if (hero.hearts < MAX_HEARTS) {
        hero.hearts++;
      } else {
        this.addScore(1000);
        this.floaters.add(item.x + 5, item.y - 4, '1000', '#ffd0d8');
      }
      this.glitter(item.x + 5, item.y + 4, 14, ['#ffd0d8', '#f0304a']);
      this.sound.play(SFX.heart);
    }

    for (const e of this.enemies) {
      if (e.state !== 'alive' || !touching(hero, e, 1)) continue;
      const stomp = e.kind !== 'spiky' && hero.vy > 0 && hero.prevY + HERO_H <= e.y + 6;
      if (stomp) this.stomp(e);
      else this.hurt(e.x + e.w / 2);
    }
  }

  private stomp(e: Enemy): void {
    const hero = this.hero;
    const points = COMBO[Math.min(this.combo, COMBO.length - 1)] ?? 100;
    this.combo++;
    this.addScore(points);
    this.floaters.add(e.x + e.w / 2, e.y - 4, String(points));
    hero.y = e.y - HERO_H;
    hero.vy = hero.held ? -310 : -210;
    hero.jumping = true;
    this.puff(e.x + e.w / 2, e.y + e.h / 2, 5);
    this.shake.add(1);
    if (e.kind === 'walker') {
      e.state = 'squashed';
      e.timer = 0.5;
      this.sound.play(SFX.stomp);
    } else {
      this.knock(e, hero.facing, false);
    }
  }

  /** Flips an enemy out of play. */
  private knock(e: Enemy, dir: number, points = true): void {
    e.state = 'knocked';
    e.vx = dir * 50;
    e.vy = -220;
    if (points) {
      this.addScore(200);
      this.floaters.add(e.x + e.w / 2, e.y - 4, '200');
    }
    this.sound.play(SFX.kick);
  }

  private hurt(fromX: number, spikes = false): void {
    const hero = this.hero;
    if (hero.invulnerable > 0) return;
    hero.hearts--;
    this.shake.add(2.5);
    if (hero.hearts <= 0) {
      this.die();
      return;
    }
    this.sound.play(SFX.hurt);
    hero.invulnerable = INVULNERABLE;
    hero.lock = 0.3;
    hero.vx = (hero.x + HERO_W / 2 < fromX ? -1 : 1) * 120;
    hero.vy = spikes ? -300 : -180;
    hero.jumping = false;
    hero.springing = false;
    hero.grounded = false;
    hero.platform = null;
  }

  // Flags, dying and finishing.

  private reachFlags(): void {
    const hero = this.hero;
    for (const flag of this.world.checkpoints) {
      const x = flag.col * TILE;
      if (flag.reached || hero.x + HERO_W < x + 6 || hero.x > x + 10) continue;
      flag.reached = true;
      this.checkpoint = flag;
      this.sound.play(SFX.checkpoint);
      this.glitter(x + 8, (flag.row - 2) * TILE, 20, ['#ffffff', '#8aff8a', '#ffe070']);
    }
    const goal = this.world.goal;
    if (hero.x + HERO_W < goal.col * TILE + 6) return;
    this.phase = 'goal';
    this.phaseTime = 0;
    this.goalStage = 'slide';
    goal.reached = true;
    hero.x = goal.col * TILE + 7 - HERO_W;
    hero.vx = 0;
    hero.vy = 0;
    hero.facing = 1;
    hero.platform = null;
    this.grabY = hero.y;
    this.sound.play(SFX.pole);
  }

  private goal(dt: number): void {
    const hero = this.hero;
    const goal = this.world.goal;
    const ground = (goal.row + 1) * TILE;
    this.flagDrop = Math.min(this.flagDrop + 110 * dt, (POLE_TILES - 2) * TILE);
    if (this.goalStage === 'slide') {
      hero.y = Math.min(hero.y + 120 * dt, ground - HERO_H);
      if (hero.y < ground - HERO_H || this.phaseTime < 0.5) return;
      this.goalStage = 'walk';
      this.phaseTime = 0;
      // Grabbing the pole higher up is worth more.
      const height = Math.max(1, Math.round((ground - HERO_H - this.grabY) / TILE));
      this.flagBonus = Math.min(5000, height * 500);
      this.addScore(this.flagBonus);
      this.floaters.add(goal.col * TILE + 8, this.grabY, String(this.flagBonus), '#ffe070');
      this.sound.play(SFX.clear);
      hero.x += 6;
    } else if (this.goalStage === 'walk') {
      hero.vx = 60;
      fall(hero, dt, false);
      hero.stride += (60 * dt) / 7;
      moveHero(this.world, hero, dt, this.events);
      if (this.phaseTime < 1.1) return;
      this.goalStage = 'done';
      this.phaseTime = 0;
      hero.visible = false;
      this.glitter(hero.x + HERO_W / 2, hero.y + HERO_H / 2, 30, ['#ffffff', '#dde6fa', '#e84a4a']);
    } else {
      // Fireworks, then the tally.
      if (Math.floor(this.phaseTime / 0.45) !== Math.floor((this.phaseTime - dt) / 0.45)) {
        this.sparks.burst(this.camX + rand(60, VIEW_W - 60), this.camY + rand(24, 90), {
          count: 40,
          speed: [40, 110],
          color: pick(FIREWORKS),
          size: [1, 2.5],
          life: [0.6, 1.2],
        });
        this.sound.play(SFX.firework);
      }
      if (this.phaseTime > 2.4) this.finish();
    }
  }

  private finish(): void {
    const time = Math.ceil(this.timeLeft);
    const gemTotal = this.world.gems;
    const tally: Tally = {
      name: this.levelName,
      coins: this.levelCoins,
      gems: this.gemsFound,
      gemTotal,
      time,
      timeBonus: time * 10,
      gemBonus: this.gemsFound >= gemTotal ? 5000 : 0,
      flagBonus: this.flagBonus,
    };
    this.addScore(tally.timeBonus + tally.gemBonus);
    this.tally.set(tally);
    this.status.set(this.level.value >= LEVELS.length - 1 ? 'won' : 'clear');
  }

  private die(): void {
    const hero = this.hero;
    hero.hearts = 0;
    hero.vx = 0;
    hero.vy = -320;
    hero.platform = null;
    hero.invulnerable = 0;
    this.phase = 'dying';
    this.phaseTime = 0;
    this.sound.play(SFX.die);
  }

  private dying(dt: number): void {
    const hero = this.hero;
    if (this.phaseTime < 0.4) return;
    hero.vy = Math.min(hero.vy + 900 * dt, MAX_FALL);
    hero.y += hero.vy * dt;
    if (this.phaseTime < 2.6) return;
    const lives = this.lives.value - 1;
    this.lives.set(lives);
    if (lives > 0) {
      this.resetLevelState();
      return;
    }
    this.sound.play(SFX.gameOver);
    this.status.set('over');
  }

  // Effects and camera.

  private puff(x: number, y: number, count: number): void {
    this.dust.burst(x, y - 2, {
      count,
      speed: [8, 30],
      angle: -Math.PI / 2,
      spread: Math.PI,
      color: ['#ffffff', '#e8eef8'],
      size: [2, 4],
      life: [0.25, 0.5],
    });
  }

  private glitter(x: number, y: number, count: number, color: string[]): void {
    this.sparks.burst(x, y, { count, speed: [30, 90], color, size: [1, 2.5] });
  }

  private splash(x: number, y: number): void {
    this.debris.burst(x, y, {
      count: 16,
      speed: [60, 150],
      angle: -Math.PI / 2,
      spread: 1.2,
      color: this.look.lava ? ['#ffe070', '#ff6a1a'] : ['#ffffff', '#a8dcff', '#3a8ee0'],
      size: [1.5, 3],
      life: [0.4, 0.8],
    });
  }

  /** Now and then, bubbles rise from lava in view. */
  private ambience(): void {
    if (!this.look.lava || Math.random() > 0.08) return;
    const world = this.world;
    const col = Math.floor((this.camX + Math.random() * VIEW_W) / TILE);
    for (let row = 1; row < world.rows; row++) {
      if (world.at(col, row) !== T.LIQUID) continue;
      if (world.at(col, row - 1) === T.LIQUID) return;
      this.sparks.burst(col * TILE + Math.random() * TILE, row * TILE + 4, {
        count: 3,
        speed: [10, 40],
        angle: -Math.PI / 2,
        spread: 0.8,
        vy: -30,
        color: ['#ffe070', '#ff9a3a', '#ff6a1a'],
        size: [1, 2.5],
        life: [0.4, 0.9],
      });
      return;
    }
  }

  private updateCamera(dt: number, snap = false): void {
    const hero = this.hero;
    const world = this.world;
    if (Math.abs(hero.vx) > 20) {
      this.lookAhead += (hero.facing * 36 - this.lookAhead) * (1 - Math.exp(-2.5 * dt));
    }
    const target = hero.x + HERO_W / 2 + this.lookAhead - VIEW_W / 2;
    const maxX = Math.max(0, world.width - VIEW_W);
    const targetY = clamp(hero.y + HERO_H / 2 - VIEW_H * 0.55, 0, world.height - VIEW_H);
    if (snap) {
      this.camX = this.prevCamX = clamp(target, 0, maxX);
      this.camY = this.prevCamY = targetY;
      return;
    }
    // A small dead zone keeps the view still while the hero shuffles.
    const offset = target - this.camX;
    const want = offset > 12 ? target - 12 : offset < -12 ? target + 12 : this.camX;
    this.camX = clamp(this.camX + (want - this.camX) * (1 - Math.exp(-10 * dt)), 0, maxX);
    this.camY += (targetY - this.camY) * (1 - Math.exp(-5 * dt));
  }
}

function levelDef(index: number): LevelDef {
  const level = LEVELS[index] ?? LEVELS[0];
  if (!level) throw new Error('Cloud Hopper has no levels');
  return level;
}

function touching(hero: Hero, box: { x: number; y: number; w: number; h: number }, inset = 0) {
  return (
    hero.x + inset < box.x + box.w &&
    hero.x + HERO_W - inset > box.x &&
    hero.y + inset < box.y + box.h &&
    hero.y + HERO_H - inset > box.y
  );
}

/** Keeps the entries of `list` that pass, in place. */
function compact<T>(list: T[], keep: (entry: T) => boolean): void {
  let kept = 0;
  for (const entry of list) if (keep(entry)) list[kept++] = entry;
  list.length = kept;
}
