/**
 * Space Rocks: pilot a ship with inertia through a field of drifting
 * rocks, splitting them into smaller and smaller pieces, while flying
 * saucers hunt you. Everything wraps around the edges of the screen.
 */
import {
  FloatingText,
  Layer,
  Particles,
  Shake,
  Signal,
  rand,
  type CanvasGame,
  type GameSound,
  type Input,
} from '../engine';
import {
  FLAME_SPARKS,
  INK,
  ROCK_SPARKS,
  SAUCER_SPARKS,
  SHIP_SPARKS,
  TEXT_FONT,
  dotSprite,
  drawBanner,
  drawDebris,
  drawRocks,
  drawSaucer,
  drawShip,
  drawTwinkles,
  drawWaiting,
  paintGlass,
  paintSpace,
} from './draw';
import {
  HEIGHT,
  ROCK_POINTS,
  ROCK_RADIUS,
  ROCK_SPEED,
  ROCK_UNITS,
  SAUCER_HULL,
  SHIP,
  SHIP_RADIUS,
  WIDTH,
  distance2,
  hitsRock,
  hitsSaucer,
  rockShape,
  saucerHitsRock,
  shatter,
  shipHitsRock,
  wrap,
  type Bullet,
  type Debris,
  type Rock,
  type RockSize,
  type Saucer,
  type Ship,
} from './geometry';
import { SAUCER_POINTS, createSaucer, flySaucer, saucerShot } from './saucer';
import { RockSounds } from './sounds';

export type Status = 'ready' | 'playing' | 'paused' | 'over';

/** The playfield as a computer player sees it, to read and never change. */
export interface Field {
  readonly ship: Readonly<Ship>;
  readonly rocks: readonly Readonly<Rock>[];
  readonly saucer: Readonly<Saucer> | null;
  readonly shots: readonly Readonly<Bullet>[];
  readonly saucerShots: readonly Readonly<Bullet>[];
}

/** Radians per second the ship turns; its thrust, drag and top speed. */
const TURN_RATE = 4.8;
const THRUST = 310;
const DRAG = 0.38;
const MAX_SPEED = 440;
const SHOT_SPEED = 570;
const SHOT_LIFE = 0.9;
const MAX_SHOTS = 5;
/** Seconds between shots while Fire is held (tapping is faster). */
const AUTOFIRE = 0.2;
const START_LIVES = 3;
const EXTRA_LIFE = 10_000;
/** Seconds after a crash before the ship tries to come back. */
const RESPAWN_DELAY = 1.8;
/** Room the ship needs around the centre to come back in. */
const SAFE_RADIUS = 110;
const SHIELD_TIME = 2.2;
const HYPER_TIME = 0.55;
/** Chance a jump to hyperspace goes wrong and destroys the ship. */
const HYPER_RISK = 1 / 8;
const OVER_DELAY = 2.4;
const WAVE_DELAY = 2.2;
const BANNER_TIME = 2.4;
const MAX_SAUCER_SHOTS = 3;

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const THRUST_KEYS = ['ArrowUp', 'KeyW'];
const FIRE = ['Space'];
const HYPER = ['ShiftLeft', 'ShiftRight', 'KeyH'];

/** Large rocks in a wave. */
const waveSize = (wave: number) => Math.min(11, 2 + wave * 2);

export class RocksGame implements CanvasGame {
  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly step = 1 / 120;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly lives = new Signal(START_LIVES);
  readonly wave = new Signal(0);

  private readonly ship: Ship = {
    x: WIDTH / 2,
    y: HEIGHT / 2,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    alive: false,
    thrusting: false,
    shield: 0,
    hyper: 0,
  };
  private rocks: Rock[] = [];
  private shots: Bullet[] = [];
  private saucerShots: Bullet[] = [];
  private saucer: Saucer | null = null;
  private debris: Debris[] = [];

  private time = 0;
  private respawn = 0;
  private overIn = 0;
  private nextWave = 0;
  private banner = 0;
  private saucerIn = 0;
  private reload = 0;
  private hyperReload = 0;
  private beatIn = 0;
  private beatHigh = false;
  /** Shots left to clear the wave, and how many it started with. */
  private units = 0;
  private waveUnits = 1;
  private readonly sounds: RockSounds;

  private readonly particles = new Particles({ drag: 1.4, glow: true, max: 700 });
  private readonly texts = new FloatingText(TEXT_FONT, 1.2);
  private readonly shake = new Shake();
  private readonly space = new Layer(WIDTH, HEIGHT, paintSpace);
  private readonly glass = new Layer(WIDTH, HEIGHT, paintGlass);
  private readonly shotDot = dotSprite('#ffffff', 'rgb(140 235 255 / 0.55)');
  private readonly saucerDot = dotSprite('#fff4e0', 'rgb(255 140 60 / 0.6)');

  constructor(sound: GameSound) {
    this.sounds = new RockSounds(sound);
    // Rocks drift behind the title screen.
    for (let i = 0; i < 5; i++) this.addRock(0, rand(0, WIDTH), rand(0, HEIGHT), 1);
  }

  /** What a computer player sees: the ship, the rocks, the saucer and the shots in flight. */
  get field(): Field {
    const { ship, rocks, saucer, shots, saucerShots } = this;
    return { ship, rocks, saucer, shots, saucerShots };
  }

  start(): void {
    this.reset();
    this.status.set('playing');
    this.startWave(1);
    this.spawnShip();
  }

  pause(): void {
    if (this.status.value !== 'playing') return;
    this.status.set('paused');
    this.silence();
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  /** Stops the engine rumble and the saucer's siren; they restart as needed. */
  silence(): void {
    this.sounds.silence();
  }

  private reset(): void {
    this.silence();
    this.rocks = [];
    this.shots = [];
    this.saucerShots = [];
    this.saucer = null;
    this.debris = [];
    this.ship.alive = false;
    this.ship.thrusting = false;
    this.respawn = 0;
    this.overIn = 0;
    this.nextWave = 0;
    this.particles.clear();
    this.texts.clear();
    this.shake.reset();
    this.score.set(0);
    this.lives.set(START_LIVES);
    this.wave.set(0);
  }

  update(dt: number, input: Input): void {
    this.time += dt;
    this.particles.update(dt);
    this.texts.update(dt);
    this.shake.update(dt);
    this.moveRocks(dt);
    this.moveDebris(dt);
    // On the title and Game Over screens the rocks just drift.
    if (this.status.value !== 'playing') return;

    this.banner = Math.max(0, this.banner - dt);
    this.updateShip(dt, input);
    moveShots(this.shots, dt);
    moveShots(this.saucerShots, dt);
    this.updateSaucer(dt);
    this.collide(dt);
    this.heartbeat(dt);
    this.advanceWave(dt);
  }

  // The ship

  private updateShip(dt: number, input: Input): void {
    const ship = this.ship;
    if (!ship.alive) {
      this.sounds.thrust(false);
      if (this.lives.value === 0) {
        this.overIn -= dt;
        if (this.overIn <= 0) this.finish();
      } else {
        this.respawn -= dt;
        if (this.respawn <= 0 && this.centreClear()) this.spawnShip();
      }
      return;
    }
    if (ship.hyper > 0) {
      ship.hyper -= dt;
      if (ship.hyper <= 0) this.leaveHyperspace();
      return;
    }

    ship.angle += input.axis(LEFT, RIGHT) * TURN_RATE * dt;
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    const thrusting = input.held(...THRUST_KEYS);
    if (thrusting) {
      ship.vx += cos * THRUST * dt;
      ship.vy += sin * THRUST * dt;
      if (Math.random() < 0.5) {
        this.particles.burst(ship.x - cos * 8, ship.y - sin * 8, {
          count: 1,
          speed: [70, 150],
          angle: ship.angle + Math.PI,
          spread: 0.5,
          color: FLAME_SPARKS,
          size: [1.2, 2.4],
          life: [0.12, 0.3],
          vx: ship.vx,
          vy: ship.vy,
        });
      }
    }
    const drag = Math.exp(-DRAG * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > MAX_SPEED) {
      ship.vx *= MAX_SPEED / speed;
      ship.vy *= MAX_SPEED / speed;
    }
    ship.x = wrap(ship.x + ship.vx * dt, WIDTH);
    ship.y = wrap(ship.y + ship.vy * dt, HEIGHT);
    ship.shield = Math.max(0, ship.shield - dt);
    ship.thrusting = thrusting;
    this.sounds.thrust(thrusting);

    this.reload -= dt;
    if (input.pressed(...FIRE) || (input.held(...FIRE) && this.reload <= 0)) this.fire();
    this.hyperReload -= dt;
    if (input.pressed(...HYPER) && this.hyperReload <= 0) this.enterHyperspace();
  }

  private fire(): void {
    const ship = this.ship;
    if (this.shots.length >= MAX_SHOTS) return;
    const cos = Math.cos(ship.angle);
    const sin = Math.sin(ship.angle);
    this.shots.push({
      x: ship.x + cos * 15,
      y: ship.y + sin * 15,
      vx: ship.vx + cos * SHOT_SPEED,
      vy: ship.vy + sin * SHOT_SPEED,
      life: SHOT_LIFE,
    });
    this.reload = AUTOFIRE;
    this.sounds.shot(ship.x);
  }

  private spawnShip(): void {
    Object.assign(this.ship, {
      x: WIDTH / 2,
      y: HEIGHT / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      alive: true,
      shield: SHIELD_TIME,
      hyper: 0,
    });
    this.reload = 0;
    this.hyperReload = 0.3;
    this.sounds.spawn();
  }

  /** Whether the middle of the screen is safe to come back to. */
  private centreClear(): boolean {
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;
    for (const rock of this.rocks) {
      const room = SAFE_RADIUS + rock.outer;
      if (distance2(rock.x, rock.y, cx, cy) < room * room) return false;
    }
    if (this.saucer && distance2(this.saucer.x, this.saucer.y, cx, cy) < 160 * 160) return false;
    return !this.saucerShots.some((shot) => distance2(shot.x, shot.y, cx, cy) < 90 * 90);
  }

  private enterHyperspace(): void {
    const ship = this.ship;
    ship.hyper = HYPER_TIME;
    this.hyperReload = HYPER_TIME + 0.4;
    this.sounds.thrust(false);
    this.warp(26);
    this.sounds.warp(ship.x, true);
  }

  private leaveHyperspace(): void {
    const ship = this.ship;
    ship.hyper = 0;
    ship.x = rand(40, WIDTH - 40);
    ship.y = rand(40, HEIGHT - 40);
    ship.vx = 0;
    ship.vy = 0;
    this.warp(20);
    this.sounds.warp(ship.x, false);
    // Sometimes the jump goes wrong.
    if (Math.random() < HYPER_RISK) {
      this.texts.add(ship.x, ship.y - 26, 'MALFUNCTION', '#ff9a6a');
      this.killShip();
    }
  }

  /** The shimmer of the ship vanishing into or out of hyperspace. */
  private warp(count: number): void {
    this.particles.burst(this.ship.x, this.ship.y, {
      count,
      speed: [25, 150],
      color: ['#9ff6ff', '#ffffff', '#6fc8ff'],
      size: [1, 2.4],
      life: [0.25, 0.65],
    });
  }

  private killShip(): void {
    const ship = this.ship;
    ship.alive = false;
    this.sounds.thrust(false);
    shatter(this.debris, SHIP, ship, ship.angle, 1, INK.ship.core, {
      speed: [15, 70],
      life: [1.4, 2.4],
    });
    this.particles.burst(ship.x, ship.y, {
      count: 46,
      speed: [30, 220],
      color: SHIP_SPARKS,
      size: [1.2, 3],
      life: [0.4, 1.2],
      vx: ship.vx * 0.3,
      vy: ship.vy * 0.3,
    });
    this.shake.add(9);
    this.sounds.shipBoom(ship.x);
    const lives = this.lives.value - 1;
    this.lives.set(lives);
    if (lives === 0) this.overIn = OVER_DELAY;
    else this.respawn = RESPAWN_DELAY;
  }

  private finish(): void {
    this.saucer = null;
    this.saucerShots = [];
    this.silence();
    this.status.set('over');
  }

  // Rocks and waves

  private addRock(size: RockSize, x: number, y: number, pace: number, vx = 0, vy = 0): void {
    const { shape, outer, inner } = rockShape(ROCK_RADIUS[size]);
    const heading = rand(0, Math.PI * 2);
    const [slow, fast] = ROCK_SPEED[size];
    const speed = rand(slow, fast) * pace;
    this.rocks.push({
      x,
      y,
      vx: vx + Math.cos(heading) * speed,
      vy: vy + Math.sin(heading) * speed,
      angle: rand(0, Math.PI * 2),
      spin: rand(-1, 1) * (0.3 + size * 0.35),
      size,
      shape,
      outer,
      inner,
      dead: false,
    });
  }

  /** How much faster rocks drift in later waves. */
  private pace(): number {
    return 1 + Math.min(0.6, (this.wave.value - 1) * 0.07);
  }

  private startWave(wave: number): void {
    this.wave.set(wave);
    const count = waveSize(wave);
    for (let i = 0; i < count; i++) {
      // Rocks come in from the edges, never on top of the ship.
      let spot = edgeSpot();
      while (distance2(spot.x, spot.y, this.ship.x, this.ship.y) < 200 * 200) spot = edgeSpot();
      this.addRock(0, spot.x, spot.y, this.pace());
    }
    this.units = count * ROCK_UNITS[0];
    this.waveUnits = this.units;
    this.banner = BANNER_TIME;
    this.saucerIn = this.saucerDelay();
    this.beatIn = 0.6;
  }

  private advanceWave(dt: number): void {
    if (this.rocks.length > 0) return;
    if (this.nextWave === 0) {
      this.nextWave = WAVE_DELAY;
      return;
    }
    this.nextWave -= dt;
    if (this.nextWave <= 0) {
      this.nextWave = 0;
      this.startWave(this.wave.value + 1);
    }
  }

  private moveRocks(dt: number): void {
    for (const rock of this.rocks) {
      rock.x = wrap(rock.x + rock.vx * dt, WIDTH);
      rock.y = wrap(rock.y + rock.vy * dt, HEIGHT);
      rock.angle += rock.spin * dt;
    }
  }

  /** Blows a rock apart into two smaller ones, or into dust if it's small. */
  private breakRock(rock: Rock, scored: boolean): void {
    rock.dead = true;
    this.units = Math.max(0, this.units - 1);
    const size = rock.size;
    if (scored) this.addScore(ROCK_POINTS[size]);
    this.particles.burst(rock.x, rock.y, {
      count: [26, 16, 10][size] ?? 10,
      speed: [30, 190],
      color: ROCK_SPARKS,
      size: [1, 2.6],
      life: [0.3, 0.9],
      vx: rock.vx * 0.5,
      vy: rock.vy * 0.5,
    });
    shatter(this.debris, rock.shape, rock, rock.angle, 1, INK.rock.core, {
      count: [5, 4, 3][size] ?? 3,
      speed: [20, 90],
      life: [0.5, 1.1],
    });
    this.shake.add([4, 2.2, 1][size] ?? 1);
    this.sounds.rockBoom(size, rock.x);
    if (size === 2) return;
    const pace = this.pace();
    for (let i = 0; i < 2; i++) {
      this.addRock(size === 0 ? 1 : 2, rock.x, rock.y, pace, rock.vx * 0.4, rock.vy * 0.4);
    }
  }

  // Saucers

  private saucerDelay(): number {
    return Math.max(5, rand(13, 19) - this.wave.value * 0.8);
  }

  private updateSaucer(dt: number): void {
    const saucer = this.saucer;
    if (!saucer) {
      if (!this.ship.alive || this.rocks.length === 0) return;
      // They come sooner when only a few rocks are left.
      this.saucerIn -= this.units <= 3 ? dt * 2 : dt;
      if (this.saucerIn <= 0) this.saucer = createSaucer(this.score.value);
      return;
    }

    const action = flySaucer(saucer, dt);
    if (action === 'gone') {
      this.removeSaucer();
      return;
    }
    if (action === 'fire' && this.saucerShots.length < MAX_SAUCER_SHOTS) {
      this.saucerShots.push(saucerShot(saucer, this.ship, this.score.value));
      this.sounds.saucerShot(saucer.x);
    }

    this.sounds.saucer(saucer, this.time, dt);
  }

  private removeSaucer(): void {
    this.saucer = null;
    this.sounds.saucer(null, 0, 0);
    this.saucerIn = this.saucerDelay();
  }

  private destroySaucer(saucer: Saucer, scored: boolean): void {
    if (scored) {
      const points = saucer.small ? SAUCER_POINTS.small : SAUCER_POINTS.big;
      this.addScore(points);
      this.texts.add(saucer.x, saucer.y - 18, String(points), INK.saucer.core);
    }
    shatter(this.debris, SAUCER_HULL, saucer, 0, saucer.radius, INK.saucer.core, {
      speed: [25, 90],
      life: [0.8, 1.5],
    });
    this.particles.burst(saucer.x, saucer.y, {
      count: 34,
      speed: [30, 200],
      color: SAUCER_SPARKS,
      size: [1.2, 2.8],
      life: [0.4, 1],
      vx: saucer.vx * 0.4,
      vy: saucer.vy * 0.4,
    });
    this.shake.add(4);
    this.sounds.saucerBoom(saucer.x);
    this.removeSaucer();
  }

  // Collisions

  /** Whether the ship can be hit now: flying, and not protected or in hyperspace. */
  private exposed(): boolean {
    return this.ship.alive && this.ship.hyper <= 0 && this.ship.shield <= 0;
  }

  private collide(dt: number): void {
    const ship = this.ship;
    // Pieces of broken rocks are added past `count` and wait for the next step.
    const count = this.rocks.length;
    for (let i = 0; i < count; i++) {
      const rock = this.rocks[i];
      if (!rock) continue;
      const shot = shotInside(this.shots, rock, dt);
      const hit = shot ?? shotInside(this.saucerShots, rock, dt);
      if (hit) {
        hit.life = 0;
        this.breakRock(rock, hit === shot);
      } else if (this.saucer && saucerHitsRock(this.saucer, rock)) {
        this.breakRock(rock, false);
        this.destroySaucer(this.saucer, false);
      } else if (this.exposed() && shipHitsRock(ship, rock)) {
        this.breakRock(rock, true);
        this.killShip();
      }
    }
    let kept = 0;
    for (const rock of this.rocks) if (!rock.dead) this.rocks[kept++] = rock;
    this.rocks.length = kept;

    const saucer = this.saucer;
    if (saucer) {
      const shot = this.shots.find((s) => s.life > 0 && hitsSaucer(saucer, s.x, s.y));
      if (shot) {
        shot.life = 0;
        this.destroySaucer(saucer, true);
      } else if (
        ship.alive &&
        ship.hyper <= 0 &&
        hitsSaucer(saucer, ship.x, ship.y, SHIP_RADIUS * 0.8)
      ) {
        this.destroySaucer(saucer, true);
        if (ship.shield <= 0) this.killShip();
      }
    }

    if (!this.exposed()) return;
    const hit = this.saucerShots.find(
      (shot) =>
        shot.life > 0 && distance2(shot.x, shot.y, ship.x, ship.y) < SHIP_RADIUS * SHIP_RADIUS,
    );
    if (hit) {
      hit.life = 0;
      this.killShip();
    }
  }

  // Scoring and sound

  private addScore(points: number): void {
    const before = this.score.value;
    const after = before + points;
    this.score.set(after);
    if (Math.floor(after / EXTRA_LIFE) === Math.floor(before / EXTRA_LIFE)) return;
    this.lives.set(this.lives.value + 1);
    this.texts.add(WIDTH / 2, 64, 'EXTRA SHIP', INK.ship.glow);
    this.sounds.extraShip();
  }

  /** The two-note pulse, quickening as the wave thins out. */
  private heartbeat(dt: number): void {
    if (this.rocks.length === 0 || (this.lives.value === 0 && !this.ship.alive)) return;
    this.beatIn -= dt;
    if (this.beatIn > 0) return;
    this.beatIn = 0.2 + (0.8 * this.units) / this.waveUnits;
    this.beatHigh = !this.beatHigh;
    this.sounds.beat(this.beatHigh);
  }

  private moveDebris(dt: number): void {
    let kept = 0;
    for (const piece of this.debris) {
      piece.life -= dt;
      if (piece.life <= 0) continue;
      piece.x = wrap(piece.x + piece.vx * dt, WIDTH);
      piece.y = wrap(piece.y + piece.vy * dt, HEIGHT);
      piece.angle += piece.spin * dt;
      this.debris[kept++] = piece;
    }
    this.debris.length = kept;
  }

  // Drawing

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    this.shake.apply(ctx);
    this.space.draw(ctx);
    drawTwinkles(ctx, this.time);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    drawRocks(ctx, this.rocks);
    if (this.saucer) drawSaucer(ctx, this.saucer, this.time);
    drawShip(ctx, this.ship, this.time);
    drawDebris(ctx, this.debris);
    for (const shot of this.shots)
      if (shot.life > 0) this.shotDot.draw(ctx, shot.x - 9, shot.y - 9);
    for (const shot of this.saucerShots) {
      if (shot.life > 0) this.saucerDot.draw(ctx, shot.x - 9, shot.y - 9);
    }
    ctx.globalCompositeOperation = 'source-over';
    this.particles.draw(ctx);
    this.texts.draw(ctx);

    if (this.status.value === 'playing') {
      if (this.banner > 0) {
        const t = this.banner / BANNER_TIME;
        const alpha = Math.min(1, t * 3, (1 - t) * 6);
        const title = `WAVE ${this.wave.value}`;
        drawBanner(ctx, title, `${waveSize(this.wave.value)} ROCKS INBOUND`, alpha);
      }
      if (!this.ship.alive && this.lives.value > 0 && this.respawn <= 0)
        drawWaiting(ctx, this.time);
    }
    ctx.restore();
    this.glass.draw(ctx);
  }
}

/** A live shot inside the rock now, or halfway through its last move. */
function shotInside(shots: Bullet[], rock: Rock, dt: number): Bullet | undefined {
  return shots.find(
    (shot) =>
      shot.life > 0 &&
      (hitsRock(rock, shot.x, shot.y) ||
        hitsRock(rock, shot.x - shot.vx * dt * 0.5, shot.y - shot.vy * dt * 0.5)),
  );
}

/** A random place near an edge of the screen. */
function edgeSpot(): { x: number; y: number } {
  const across = Math.random() < 0.5;
  const near = Math.random() < 0.5;
  const edge = (size: number) => (near ? rand(0, 40) : rand(size - 40, size));
  return across ? { x: rand(0, WIDTH), y: edge(HEIGHT) } : { x: edge(WIDTH), y: rand(0, HEIGHT) };
}

/** Moves shots on, dropping the ones that have run out or hit something. */
function moveShots(shots: Bullet[], dt: number): void {
  let kept = 0;
  for (const shot of shots) {
    shot.life -= dt;
    if (shot.life <= 0) continue;
    shot.x = wrap(shot.x + shot.vx * dt, WIDTH);
    shot.y = wrap(shot.y + shot.vy * dt, HEIGHT);
    shots[kept++] = shot;
  }
  shots.length = kept;
}
