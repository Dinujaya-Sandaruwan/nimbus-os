/**
 * Invaders: hold off a marching formation of aliens with a cannon that
 * rides along the ground. The aliens step one at a time, so the formation
 * ripples; the fewer are left, the faster they go, and the lower each
 * wave starts. Shields soak up fire until it has eaten through them.
 */
import {
  FloatingText,
  Layer,
  Particles,
  Shake,
  Signal,
  clamp,
  note,
  pick,
  rand,
  type CanvasGame,
  type GameSound,
  type Input,
  type SustainedSound,
  type Tone,
} from '../engine';
import {
  BACKGROUND,
  BOMB_H,
  BOMB_SPLAT,
  BOMB_W,
  H,
  PLAYER,
  PLAYER_COLOR,
  ROW_COLORS,
  ROW_SPECIES,
  SAUCER_COLOR,
  SHOT_BOOM,
  SPECIES_POINTS,
  W,
  bakeArt,
  drawGlow,
  drawSprite,
  paintBackdrop,
  paintGlass,
  seeded,
  solid,
  widthOf,
  type Art,
  type Sprite,
} from './art';
import { ALIEN_H, Formation, type Alien } from './formation';
import { Ground, Shield } from './shields';

export type Status = 'ready' | 'playing' | 'paused' | 'over';
/** Within a game: the wave appearing, fighting, the cannon hit, the wave beaten. */
type Phase = 'spawning' | 'play' | 'dying' | 'cleared';

export const SAUCER_Y = 22;
export const SAUCER_W = 16;
const SAUCER_H = 7;
export const SAUCER_SPEED = 38;
const MYSTERY = [50, 100, 100, 150, 150, 200, 300];

const SHIELD_Y = 176;
const SHIELD_XS = [27, 76, 125, 174];
export const PLAYER_Y = 200;
export const PLAYER_W = widthOf(PLAYER);
export const PLAYER_SPEED = 75;
const GROUND_Y = 214;
const LIVES_Y = 222;

export const SHOT_SPEED = 250;
export const SHOT_H = 4;
const FIRE = ['Space', 'ArrowUp', 'KeyZ', 'KeyW'];
/** Bomb speeds by kind: plunger, zig-zag, bolt. */
const BOMB_SPEED = [62, 74, 115];

const START_LIVES = 3;
const BONUS_LIFE_AT = 1500;
const SPAWN_TIME = 0.8;
const DEATH_TIME = 1.6;
const CLEAR_TIME = 2.4;

/** The march's four descending bass notes. */
const BEAT = ['A2', 'G2', 'F2', 'E2'].map(note);

export interface Bomb {
  x: number;
  y: number;
  kind: number;
  speed: number;
  t: number;
}

interface Boom {
  sprite: (art: Art) => Sprite | undefined;
  x: number;
  y: number;
  t: number;
}

export class InvadersGame implements CanvasGame {
  readonly width = W;
  readonly height = H;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly lives = new Signal(START_LIVES);
  readonly wave = new Signal(1);
  /** A message over the play area between waves, or null. */
  readonly banner = new Signal<string | null>(null);

  private phase: Phase = 'spawning';
  private phaseTime = 0;
  private time = 0;

  private readonly formation = new Formation({
    pass: () => this.marchBeat(),
    moved: (alien) => this.alienMoved(alien),
  });
  private beat = 0;
  private lastBeat = -1;

  private playerX = 0;
  private shot: { x: number; y: number } | null = null;
  private shots = 0;
  private bombs: Bomb[] = [];
  private bombTimer = 0;
  private saucer: { x: number; dir: number } | null = null;
  private saucerTimer = 0;
  private saucerHum: SustainedSound | null = null;
  private saucerScore: { x: number; points: number; t: number } | null = null;
  private booms: Boom[] = [];
  private invaded = false;
  private bonusGiven = false;

  private readonly shields = SHIELD_XS.map((x) => new Shield(x, SHIELD_Y));
  private readonly ground = new Ground(GROUND_Y);
  private readonly particles = new Particles({ gravity: 50, drag: 1.8, glow: true, max: 400 });
  private readonly texts = new FloatingText('800 7px ui-monospace, Menlo, monospace', 1.1);
  private readonly shake = new Shake();
  private readonly backdrop = new Layer(W, H, (ctx) => paintBackdrop(ctx, GROUND_Y));
  private readonly glass = new Layer(W, H, paintGlass);
  private readonly twinkles = makeTwinkles();
  private art: Art | null = null;

  constructor(private readonly sound: GameSound) {
    this.reset();
    // The title screen shows the whole formation waiting.
    this.phaseTime = SPAWN_TIME;
  }

  /** Starts a new game. */
  start(): void {
    this.reset();
    this.status.set('playing');
  }

  pause(): void {
    if (this.status.value === 'playing') this.status.set('paused');
    this.stopHum();
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  /** Silences anything still sounding, e.g. when the window closes. */
  dispose(): void {
    this.stopHum();
  }

  private reset(): void {
    this.score.set(0);
    this.lives.set(START_LIVES);
    this.wave.set(1);
    this.banner.set(null);
    this.bonusGiven = false;
    this.invaded = false;
    this.playerX = (W - PLAYER_W) / 2;
    this.ground.reset();
    this.particles.clear();
    this.texts.clear();
    this.shake.reset();
    this.setupWave();
  }

  private setupWave(): void {
    this.formation.setup(this.wave.value);
    for (const shield of this.shields) shield.reset();
    this.shot = null;
    this.shots = 0;
    this.bombs = [];
    this.bombTimer = 1.4;
    this.saucer = null;
    this.stopHum();
    this.saucerTimer = rand(16, 24);
    this.saucerScore = null;
    this.booms = [];
    this.phase = 'spawning';
    this.phaseTime = 0;
  }

  // ─── What's on screen, to read (e.g. for a computer player) ────────────

  /** The cannon's left edge. */
  get cannonX(): number {
    return this.playerX;
  }

  /** Whether the cannon's shot is still on its way up. */
  get shotFlying(): boolean {
    return this.shot !== null;
  }

  get fallingBombs(): readonly Readonly<Bomb>[] {
    return this.bombs;
  }

  get mysteryShip(): Readonly<{ x: number; dir: number }> | null {
    return this.saucer;
  }

  get invaders(): readonly Readonly<Alien>[] {
    return this.formation.aliens;
  }

  get bunkers(): readonly Shield[] {
    return this.shields;
  }

  /** Whether the fight is on (not between lives or waves). */
  get fighting(): boolean {
    return this.active();
  }

  /** Whether the fight is on (not between lives or waves). */
  private active(): boolean {
    return this.phase === 'play';
  }

  update(dt: number, input: Input): void {
    this.time += dt;
    this.particles.update(dt);
    this.texts.update(dt);
    this.shake.update(dt);
    if (this.status.value !== 'playing') return;

    this.phaseTime += dt;
    let kept = 0;
    for (const boom of this.booms) {
      boom.t -= dt;
      if (boom.t > 0) this.booms[kept++] = boom;
    }
    this.booms.length = kept;
    if (this.saucerScore) {
      this.saucerScore.t -= dt;
      if (this.saucerScore.t <= 0) this.saucerScore = null;
    }

    switch (this.phase) {
      case 'spawning':
        this.movePlayer(dt, input);
        if (this.phaseTime >= SPAWN_TIME) this.phase = 'play';
        return;
      case 'dying':
        if (this.phaseTime >= DEATH_TIME) this.afterDeath();
        return;
      case 'cleared':
        this.movePlayer(dt, input);
        if (this.phaseTime >= CLEAR_TIME) this.nextWave();
        return;
      case 'play':
        this.movePlayer(dt, input);
        this.fire(input);
        this.updateShot(dt);
        if (this.active()) this.formation.march(dt);
        if (this.active()) this.updateBombs(dt);
        if (this.active()) this.dropBombs(dt);
        if (this.active()) this.updateSaucer(dt);
    }
  }

  private movePlayer(dt: number, input: Input): void {
    const move = input.axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']);
    this.playerX = clamp(this.playerX + move * PLAYER_SPEED * dt, 6, W - 6 - PLAYER_W);
  }

  /** One shot at a time; holding the key fires again as soon as it's gone. */
  private fire(input: Input): void {
    if (this.shot || !(input.pressed(...FIRE) || input.held(...FIRE))) return;
    const x = Math.round(this.playerX) + Math.floor(PLAYER_W / 2);
    this.shot = { x, y: PLAYER_Y - SHOT_H };
    this.shots++;
    this.sound.play([
      { wave: 'square', freq: 1500, to: 380, dur: 0.11, gain: 0.07, pan: pan(x) },
      { wave: 'noise', freq: 5000, to: 1200, dur: 0.06, gain: 0.05 },
    ]);
  }

  private updateShot(dt: number): void {
    const shot = this.shot;
    if (!shot) return;
    // Small steps, so the shot can't skip over a thin alien or a pixel.
    const distance = SHOT_SPEED * dt;
    const steps = Math.ceil(distance / 2);
    for (let i = 0; i < steps; i++) {
      shot.y -= distance / steps;
      if (this.shotHits(shot.x, shot.y)) {
        this.shot = null;
        return;
      }
    }
  }

  /** Whether the shot at (x, top) hit something, dealing with what it hit. */
  private shotHits(x: number, top: number): boolean {
    const bottom = top + SHOT_H;
    if (top <= 12) {
      this.boom((art) => art.shotBoom, x - 4, 8, 0.2);
      return true;
    }

    const alien = this.formation.hit(x, top, bottom);
    if (alien) {
      this.killAlien(alien);
      return true;
    }

    const saucer = this.saucer;
    if (
      saucer &&
      top < SAUCER_Y + SAUCER_H &&
      bottom > SAUCER_Y &&
      x >= saucer.x &&
      x < saucer.x + SAUCER_W
    ) {
      this.hitSaucer(saucer.x);
      return true;
    }

    for (let i = 0; i < this.bombs.length; i++) {
      const bomb = this.bombs[i];
      if (!bomb || x < bomb.x - 1 || x > bomb.x + BOMB_W) continue;
      if (top >= bomb.y + BOMB_H || bottom <= bomb.y) continue;
      // The fast bolt shrugs off a shot; the others burst with it.
      if (bomb.kind !== 2) this.bombs.splice(i, 1);
      this.boom((art) => art.shotBoom, x - 4, top - 4, 0.15);
      this.sound.play({ wave: 'square', freq: 900, to: 1800, dur: 0.05, gain: 0.06 });
      return true;
    }

    for (const shield of this.shields) {
      if (!shield.near(x, top, 1, SHOT_H)) continue;
      const y = shield.scan(x, bottom - 1, top);
      if (y === null) continue;
      shield.erode(SHOT_BOOM, x, y - 2);
      this.chip(x, y, '#4cf06f');
      return true;
    }
    return false;
  }

  private killAlien(alien: Alien): void {
    this.formation.kill(alien);
    const points = SPECIES_POINTS[ROW_SPECIES[alien.row] ?? 0];
    this.addScore(points);
    const cx = alien.x + alien.w / 2;
    this.boom((art) => art.alienBooms[alien.row], Math.round(cx - 6.5), alien.y, 0.28);
    this.particles.burst(cx, alien.y + ALIEN_H / 2, {
      count: 14,
      speed: [20, 75],
      color: [ROW_COLORS[alien.row] ?? '#fff', '#ffffff'],
      size: [0.6, 1.4],
      life: [0.3, 0.7],
    });
    this.sound.play([
      { wave: 'noise', freq: 2600, to: 400, dur: 0.2, gain: 0.22, pan: pan(cx) },
      { wave: 'square', freq: 520, to: 90, dur: 0.16, gain: 0.08, pan: pan(cx) },
    ]);
    if (this.formation.alive === 0) this.clearWave();
  }

  private hitSaucer(x: number): void {
    const points = pick(MYSTERY);
    this.addScore(points);
    this.saucer = null;
    this.stopHum();
    this.saucerScore = { x, points, t: 1.3 };
    this.boom((art) => art.saucerBoom, x, SAUCER_Y, 0.45);
    this.particles.burst(x + SAUCER_W / 2, SAUCER_Y + 3, {
      count: 30,
      speed: [25, 110],
      color: [SAUCER_COLOR, '#ffd0d4', '#ffb14b'],
      size: [0.6, 1.6],
      life: [0.4, 1],
    });
    this.shake.add(1.5);
    this.sound.play([
      { wave: 'noise', freq: 3000, to: 300, dur: 0.35, gain: 0.25, pan: pan(x) },
      ...[1320, 990, 1320, 1760, 2090].map((freq, i): Tone => ({
        wave: 'triangle',
        freq,
        at: 0.08 + i * 0.07,
        dur: 0.1,
        gain: 0.14,
      })),
    ]);
  }

  private addScore(points: number): void {
    const score = this.score.value + points;
    this.score.set(score);
    if (!this.bonusGiven && score >= BONUS_LIFE_AT) {
      this.bonusGiven = true;
      this.lives.set(this.lives.value + 1);
      this.texts.add(this.playerX + PLAYER_W / 2, PLAYER_Y - 8, 'EXTRA LIFE', PLAYER_COLOR);
      this.sound.play(
        [523, 784, 1047, 1568].map((freq, i): Tone => ({
          wave: 'square',
          freq,
          at: i * 0.07,
          dur: 0.09,
          gain: 0.1,
        })),
      );
    }
  }

  /** An alien stepped: it wears down shields it walks into, or lands. */
  private alienMoved(alien: Alien): boolean {
    const bottom = alien.y + ALIEN_H;
    if (bottom >= SHIELD_Y) {
      for (const shield of this.shields) {
        if (shield.near(alien.x, alien.y, alien.w, ALIEN_H)) {
          shield.clearBox(alien.x, alien.y, alien.w, ALIEN_H);
        }
      }
    }
    if (bottom >= PLAYER_Y) this.invade();
    return this.active();
  }

  /** The march's heartbeat, one note per pass through the formation. */
  private marchBeat(): void {
    if (this.time - this.lastBeat <= 0.09) return;
    this.lastBeat = this.time;
    const freq = BEAT[this.beat++ % BEAT.length] ?? 110;
    this.sound.play([
      { wave: 'square', freq, dur: 0.1, gain: 0.13 },
      { wave: 'triangle', freq: freq * 2, dur: 0.08, gain: 0.12 },
    ]);
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bomb = this.bombs[i];
      if (!bomb) continue;
      bomb.t += dt;
      if (this.bombHits(bomb, dt)) this.bombs.splice(i, 1);
      if (!this.active()) return;
    }
  }

  /** Moves a bomb down; whether it hit something and is gone. */
  private bombHits(bomb: Bomb, dt: number): boolean {
    const distance = bomb.speed * dt;
    const steps = Math.ceil(distance / 2);
    const cx = bomb.x + 1;
    for (let i = 0; i < steps; i++) {
      bomb.y += distance / steps;
      const bottom = bomb.y + BOMB_H;

      if (this.hitsPlayer(cx, bomb.y, bottom)) {
        this.killPlayer();
        return true;
      }
      for (const shield of this.shields) {
        if (!shield.near(bomb.x, bomb.y, BOMB_W, BOMB_H)) continue;
        const y = shield.scan(cx, bomb.y, bottom - 1);
        if (y === null) continue;
        shield.erode(BOMB_SPLAT, cx, y + 2);
        this.chip(cx, y, '#4cf06f');
        return true;
      }
      if (bottom >= GROUND_Y) {
        this.ground.pit(cx);
        this.boom((art) => art.bombBooms[bomb.kind], cx - 4, GROUND_Y - 7, 0.18);
        return true;
      }
    }
    return false;
  }

  private hitsPlayer(cx: number, top: number, bottom: number): boolean {
    const left = Math.round(this.playerX);
    if (bottom <= PLAYER_Y || top >= PLAYER_Y + PLAYER.length) return false;
    if (cx < left - 1 || cx > left + PLAYER_W) return false;
    const from = Math.max(0, Math.floor(top - PLAYER_Y));
    const to = Math.min(PLAYER.length, Math.ceil(bottom - PLAYER_Y));
    for (let y = from; y < to; y++) {
      for (let x = cx - 1; x <= cx + 1; x++) if (solid(PLAYER, x - left, y)) return true;
    }
    return false;
  }

  private dropBombs(dt: number): void {
    this.bombTimer -= dt;
    if (this.bombTimer > 0) return;
    const wave = this.wave.value;
    this.bombTimer =
      Math.max(0.28, 0.95 - 0.06 * (wave - 1) - this.score.value / 30000) * rand(0.6, 1.3);
    if (this.bombs.length >= Math.min(3, wave + 1)) return;

    const roll = Math.random();
    const kind = roll < 0.3 ? 2 : roll < 0.65 ? 1 : 0;
    // The fast bolt comes from right above the cannon.
    const shooter =
      kind === 2
        ? this.formation.shooterNear(this.playerX + PLAYER_W / 2)
        : this.formation.randomShooter();
    if (!shooter) return;
    let speed = (BOMB_SPEED[kind] ?? 70) + Math.min(wave - 1, 6) * 5;
    if (this.formation.alive <= 8) speed *= 1.25;
    this.bombs.push({
      x: Math.round(shooter.x + shooter.w / 2 - 1),
      y: shooter.y + ALIEN_H,
      kind,
      speed,
      t: rand(0, 1),
    });
  }

  private updateSaucer(dt: number): void {
    const saucer = this.saucer;
    if (!saucer) {
      this.saucerTimer -= dt;
      if (this.saucerTimer > 0) return;
      this.saucerTimer = rand(18, 28);
      if (this.formation.alive < 8) return;
      const dir = this.shots % 2 === 0 ? 1 : -1;
      this.saucer = { x: dir > 0 ? -SAUCER_W : W, dir };
      return;
    }
    saucer.x += saucer.dir * SAUCER_SPEED * dt;
    this.saucerHum ??= this.sound.sustain({ wave: 'triangle', freq: 880, gain: 0.08 });
    this.saucerHum.set(880 + Math.sin(this.time * 26) * 220, 0.08);
    if (saucer.x > W + 2 || saucer.x < -SAUCER_W - 2) {
      this.saucer = null;
      this.stopHum();
    }
  }

  private stopHum(): void {
    this.saucerHum?.stop();
    this.saucerHum = null;
  }

  private killPlayer(): void {
    if (!this.active()) return;
    this.phase = 'dying';
    this.phaseTime = 0;
    this.bombs = [];
    this.shot = null;
    this.saucer = null;
    this.stopHum();
    const cx = this.playerX + PLAYER_W / 2;
    this.particles.burst(cx, PLAYER_Y + 4, {
      count: 40,
      speed: [20, 110],
      color: [PLAYER_COLOR, '#c8ffd4', '#ffffff', '#ffb14b'],
      size: [0.6, 1.8],
      life: [0.5, 1.2],
      angle: -Math.PI / 2,
      spread: Math.PI * 1.4,
    });
    this.shake.add(4);
    this.sound.play([
      { wave: 'noise', freq: 1400, to: 120, dur: 1.1, gain: 0.35, pan: pan(cx) },
      { wave: 'sawtooth', freq: 220, to: 40, dur: 0.9, gain: 0.12 },
    ]);
  }

  /** The aliens reached the ground: the game is lost whatever the lives. */
  private invade(): void {
    this.invaded = true;
    this.killPlayer();
    this.shake.add(6);
    this.sound.play({ wave: 'sawtooth', freq: 320, to: 70, dur: 1.3, gain: 0.14, at: 0.1 });
  }

  private afterDeath(): void {
    const lives = this.lives.value - 1;
    this.lives.set(Math.max(0, this.invaded ? 0 : lives));
    if (this.invaded || lives <= 0) {
      this.status.set('over');
      return;
    }
    this.playerX = 14;
    this.phase = 'play';
    this.phaseTime = 0;
    this.bombTimer = 1.2;
  }

  private clearWave(): void {
    this.phase = 'cleared';
    this.phaseTime = 0;
    this.bombs = [];
    this.shot = null;
    this.saucer = null;
    this.stopHum();
    this.banner.set(`Wave ${this.wave.value} cleared`);
    this.sound.play(
      [659, 784, 988, 1319].map((freq, i): Tone => ({
        wave: 'triangle',
        freq,
        at: 0.25 + i * 0.1,
        dur: 0.16,
        gain: 0.16,
      })),
    );
  }

  private nextWave(): void {
    this.wave.set(this.wave.value + 1);
    this.banner.set(null);
    this.setupWave();
  }

  private boom(sprite: Boom['sprite'], x: number, y: number, t: number): void {
    this.booms.push({ sprite, x, y, t });
  }

  /** Bits of shield flying off where it was hit. */
  private chip(x: number, y: number, color: string): void {
    this.particles.burst(x, y, {
      count: 6,
      speed: [15, 50],
      color,
      size: [0.5, 1],
      life: [0.2, 0.45],
    });
    this.sound.play({ wave: 'noise', freq: 1200, to: 300, dur: 0.06, gain: 0.06, pan: pan(x) });
  }

  render(ctx: CanvasRenderingContext2D): void {
    const art = (this.art ??= bakeArt());
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    this.shake.apply(ctx);
    this.backdrop.draw(ctx);
    this.drawTwinkles(ctx);

    // A new wave appears alien by alien, from the bottom left.
    const shown =
      this.phase === 'spawning'
        ? Math.floor((this.phaseTime / SPAWN_TIME) * this.formation.aliens.length)
        : this.formation.aliens.length;
    const playerX = Math.round(this.playerX);
    const showPlayer = this.phase !== 'dying';
    const saucerFrame = Math.floor(this.time * 8) % 2;

    // Glows first, added on, then the sprites crisp on top.
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5;
    this.formation.draw(ctx, art, shown, drawGlow);
    if (this.saucer) {
      const sprite = art.saucer[saucerFrame];
      if (sprite) drawGlow(ctx, sprite, Math.round(this.saucer.x), SAUCER_Y);
    }
    if (showPlayer) drawGlow(ctx, art.player, playerX, PLAYER_Y);
    ctx.globalAlpha = 0.9;
    if (this.shot) drawGlow(ctx, art.shot, this.shot.x, Math.round(this.shot.y));
    this.drawBombs(ctx, art, drawGlow);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    this.formation.draw(ctx, art, shown, drawSprite);
    if (this.saucer) {
      const sprite = art.saucer[saucerFrame];
      if (sprite) drawSprite(ctx, sprite, Math.round(this.saucer.x), SAUCER_Y);
    }
    if (showPlayer) drawSprite(ctx, art.player, playerX, PLAYER_Y);
    else if (this.phaseTime < DEATH_TIME * 0.8) {
      const sprite = art.playerBoom[Math.floor(this.phaseTime * 10) % 2];
      if (sprite) drawSprite(ctx, sprite, playerX - 1, PLAYER_Y);
    }
    if (this.shot) drawSprite(ctx, art.shot, this.shot.x, Math.round(this.shot.y));
    this.drawBombs(ctx, art, drawSprite);

    for (const shield of this.shields) shield.draw(ctx);
    this.ground.draw(ctx);
    // Spare cannons wait below the ground.
    for (let i = 0; i < Math.min(8, this.lives.value - 1); i++) {
      drawSprite(ctx, art.player, 8 + i * 17, LIVES_Y);
    }

    for (const boom of this.booms) {
      const sprite = boom.sprite(art);
      if (sprite) drawSprite(ctx, sprite, boom.x, boom.y);
    }
    // The points show once the saucer's burst has gone.
    if (this.saucerScore && this.saucerScore.t < 0.85) {
      this.drawSaucerScore(ctx, this.saucerScore);
    }
    this.particles.draw(ctx);
    this.texts.draw(ctx);
    ctx.restore();

    this.glass.draw(ctx);
    if (this.phase === 'dying' && this.phaseTime < 0.25) {
      ctx.fillStyle = this.invaded ? 'rgb(255 40 60 / 0.3)' : 'rgb(255 255 255 / 0.12)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawBombs(ctx: CanvasRenderingContext2D, art: Art, draw: typeof drawSprite): void {
    for (const bomb of this.bombs) {
      const frames = art.bombs[bomb.kind] ?? [];
      const sprite = frames[Math.floor(bomb.t * 12) % frames.length];
      if (sprite) draw(ctx, sprite, bomb.x, Math.round(bomb.y));
    }
  }

  private drawSaucerScore(
    ctx: CanvasRenderingContext2D,
    score: { x: number; points: number },
  ): void {
    ctx.font = '800 7px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = SAUCER_COLOR;
    ctx.fillText(String(score.points), score.x + SAUCER_W / 2, SAUCER_Y + 4);
  }

  private drawTwinkles(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#dde8ff';
    for (const star of this.twinkles) {
      ctx.globalAlpha = 0.15 + 0.6 * Math.abs(Math.sin(this.time * star.speed + star.phase));
      ctx.fillRect(star.x, star.y, 0.8, 0.8);
    }
    ctx.globalAlpha = 1;
  }
}

/** Stereo position for something at x. */
const pan = (x: number) => ((x / W) * 2 - 1) * 0.6;

function makeTwinkles() {
  const random = seeded(29);
  return Array.from({ length: 26 }, () => ({
    x: random() * W,
    y: random() * (GROUND_Y - 10),
    phase: random() * Math.PI * 2,
    speed: 0.6 + random() * 2.2,
  }));
}
