/**
 * Space Pinball: a single-table pinball game. The ball runs on sub-stepped
 * physics so it never passes through a flipper or wall; the rules are a
 * late-nineties table's: rollovers that raise the bonus multiplier, a
 * bank of drop targets, pop bumpers, an orbit with a spinner, a saucer,
 * ball save, tilt, and missions that raise the player's rank.
 */
import {
  FloatingText,
  Particles,
  Shake,
  Signal,
  rand,
  randInt,
  type CanvasGame,
  type GameSound,
  type Input,
} from '../engine';
import { Ball, Flipper, contact, hitCapsule, hitCircle, sideOf } from './physics';
import { TableRenderer } from './render';
import { TableSounds } from './sfx';
import {
  BUMPER_COLORS,
  BUMPERS,
  DRAIN_Y,
  FLIPPERS,
  GATE,
  HEIGHT,
  LANE_GUIDES,
  LANE_TOP,
  LANE_WALL,
  LANE_X,
  LOWER_LANES_Y,
  MISSIONS,
  MULTIPLIERS,
  PLUNGER_REST,
  PLUNGER_TRAVEL,
  POSTS,
  RANKS,
  ROLLOVER_Y,
  SAUCER,
  SPINNER,
  TARGETS,
  WALLS,
  WIDTH,
} from './table';

export type Status = 'ready' | 'playing' | 'paused' | 'over';
/** What the ball is doing: in play, held in the saucer, or drained. */
type Phase = 'play' | 'saucer' | 'drain' | 'ended';

export const BALLS_PER_GAME = 3;
/** Physics sub-steps per update: 1/120 s updates, 1/480 s steps. */
const SUBSTEPS = 4;
const BALL_SAVE = 6;
const SKILL_TIME = 4;
const BUMPER_KICK = 760;
const SLING_KICK = 680;

const LEFT_KEYS = ['KeyZ', 'ShiftLeft', 'ArrowLeft'];
const RIGHT_KEYS = ['Slash', 'ShiftRight', 'ArrowRight'];
const PLUNGER_KEYS = ['Space', 'ArrowDown', 'Enter'];
const NUDGE_KEYS = ['KeyX', 'ArrowUp'];

const format = (n: number) => n.toLocaleString('en-US');
/** Whether a move from `from` to `to` crossed the line at `line`. */
const crosses = (from: number, to: number, line: number) => from < line !== to < line;

function countDown(timers: number[], dt: number): void {
  for (let i = 0; i < timers.length; i++) timers[i] = Math.max(0, (timers[i] ?? 0) - dt);
}

interface Message {
  top: string;
  bottom: string;
  time: number;
}

export class PinballGame implements CanvasGame {
  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly step = 1 / 120;

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly ballNumber = new Signal(1);
  readonly rankName = new Signal(RANKS[0] ?? '');

  // Everything below is read by the renderer.
  readonly ball = new Ball();
  readonly flippers = FLIPPERS.map((spec) => new Flipper(spec));
  phase: Phase = 'play';
  time = 0;
  /** Plunger displacement (0 rest, 1 fully drawn) and its spring speed. */
  plunger = 0;
  private plungerSpeed = 0;
  private pulling = false;
  targetsDown = TARGETS.map(() => false);
  lanes = [false, false, false];
  multiplier = 0;
  readonly bumperFlash = BUMPERS.map(() => 0);
  readonly slingFlash = [0, 0];
  spinnerAngle = 0;
  private spinnerSpeed = 0;
  gateSwing = 0;
  /** Time left to finish an orbit started up the left lane. */
  orbitTimer = 0;
  saveTimer = 0;
  skillTimer = 0;
  skillLane = 0;
  rank = 0;
  mission = 0;
  missionCount = 0;
  extraBallLit = false;
  extraBalls = 0;
  tilted = false;
  lightShow = 0;
  /** Recent ball positions, newest first, for a faint motion trail. */
  readonly trail = [0, 0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0 }));

  readonly particles = new Particles({ drag: 3, glow: true, max: 300 });
  readonly texts = new FloatingText('900 15px system-ui, sans-serif', 1.2);
  readonly shake = new Shake();
  readonly sfx: TableSounds;
  private readonly renderer = new TableRenderer();

  private message: Message | null = null;
  /** What the dot-matrix display shows. */
  readonly display = { top: 'SPACE PINBALL', bottom: 'PRESS PLAY' };
  private displayTimer = 0;
  private bumperCooldown = BUMPERS.map(() => 0);
  private slingCooldown = [0, 0];
  private knockCooldown = 0;
  private rollTimer = 0;
  private targetReset = 0;
  private laneCooldown = [0, 0, 0];
  private saucerTimer = 0;
  private saucerCooldown = 0;
  private autoLaunch = 0;
  private launched = false;
  private saveArmed = true;
  private bonus = 0;
  private bonusPaid = false;
  private drainTimer = 0;
  private banks = 0;
  private missionsDone = 0;
  private tiltLevel = 0;
  private nudgeCooldown = 0;

  constructor({ sound }: { sound: GameSound }) {
    this.sfx = new TableSounds(sound);
    this.serve();
  }

  start(): void {
    this.score.set(0);
    this.ballNumber.set(1);
    this.rank = this.mission = this.missionCount = 0;
    this.rankName.set(RANKS[0] ?? '');
    this.targetsDown.fill(false);
    this.targetReset = 0;
    this.extraBalls = this.banks = this.missionsDone = 0;
    this.extraBallLit = false;
    this.lightShow = 0;
    this.particles.clear();
    this.texts.clear();
    this.serve();
    this.say('PLAYER 1', 'BALL 1', 1.6);
    this.status.set('playing');
  }

  pause(): void {
    if (this.status.value !== 'playing') return;
    this.status.set('paused');
    this.display.bottom = 'PAUSED';
    this.sfx.quiet();
  }

  resume(): void {
    if (this.status.value === 'paused') this.status.set('playing');
  }

  dispose(): void {
    this.sfx.quiet();
  }

  /** Puts a new ball on the plunger, and resets what lasts one ball. */
  private serve(): void {
    this.ball.place(LANE_X, PLUNGER_REST - this.ball.r - 0.5);
    for (const point of this.trail) {
      point.x = this.ball.x;
      point.y = this.ball.y;
    }
    for (const flipper of this.flippers) flipper.reset();
    this.phase = 'play';
    this.launched = false;
    this.saveArmed = true;
    this.saveTimer = this.skillTimer = this.orbitTimer = this.autoLaunch = 0;
    this.lanes = [false, false, false];
    this.multiplier = 0;
    this.bonus = 0;
    this.tilted = false;
    this.tiltLevel = 0;
    this.plunger = this.plungerSpeed = 0;
    this.pulling = false;
  }

  /* ------------------------------------------------------------ Update */

  update(dt: number, input: Input): void {
    this.time += dt;
    this.particles.update(dt);
    this.texts.update(dt);
    this.shake.update(dt);
    if (this.status.value !== 'playing') return;

    this.controls(dt, input);
    this.updatePlunger(dt);

    this.ball.px = this.ball.x;
    this.ball.py = this.ball.y;
    for (const flipper of this.flippers) flipper.prevAngle = flipper.angle;
    const h = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      for (const flipper of this.flippers) flipper.move(h);
      if (this.phase === 'play') this.stepBall(h);
    }

    this.timers(dt);
    if (this.phase === 'saucer') this.holdSaucer(dt);
    if (this.phase === 'drain') this.countBonus(dt);
    this.updateTrail();
    this.updateDisplay(dt);

    this.rollTimer -= dt;
    if (this.rollTimer <= 0) {
      this.rollTimer = 0.06;
      this.sfx.rolling(this.phase === 'play' ? this.ball.speed : 0);
    }
  }

  private controls(dt: number, input: Input): void {
    const { pointer } = input;
    const touching = pointer.down && pointer.inside;
    const active = this.phase !== 'drain' && this.phase !== 'ended' && !this.tilted;
    const left = input.held(...LEFT_KEYS) || (touching && pointer.x < WIDTH / 2 - 10);
    const right =
      input.held(...RIGHT_KEYS) ||
      (touching && pointer.x >= WIDTH / 2 - 10 && pointer.x < LANE_WALL);
    this.setFlipper(0, active && left);
    this.setFlipper(1, active && right);

    this.pulling =
      input.held(...PLUNGER_KEYS) || (touching && pointer.x >= LANE_WALL && pointer.y > 400);

    this.nudgeCooldown -= dt;
    this.tiltLevel = Math.max(0, this.tiltLevel - dt * 0.5);
    if (input.pressed(...NUDGE_KEYS) && this.nudgeCooldown <= 0 && this.phase === 'play') {
      this.nudge();
    }
  }

  private setFlipper(i: number, held: boolean): void {
    const flipper = this.flippers[i];
    if (!flipper || flipper.held === held) return;
    flipper.held = held;
    this.sfx.flipper(flipper.spec.x, held);
    if (held && this.phase === 'play') this.changeLanes(i === 0 ? -1 : 1);
  }

  /** Rotates the lit top lanes, as the flipper buttons do. */
  private changeLanes(direction: number): void {
    const [a = false, b = false, c = false] = this.lanes;
    this.lanes = direction < 0 ? [b, c, a] : [c, a, b];
  }

  private nudge(): void {
    this.nudgeCooldown = 0.25;
    this.shake.add(5);
    this.sfx.nudge();
    if (this.tilted) return;
    if (!this.inLane()) {
      this.ball.vx += rand(-90, 90);
      this.ball.vy -= 170;
    }
    this.tiltLevel += 1;
    if (this.tiltLevel >= 3.2) {
      this.tilted = true;
      this.skillTimer = 0;
      this.sfx.tilt();
      this.say('TILT', '', 30);
    } else if (this.tiltLevel >= 2) {
      this.say('DANGER', 'DANGER', 1.2);
    }
  }

  private inLane(): boolean {
    return this.ball.x > LANE_WALL && this.ball.y > LANE_TOP;
  }

  private updatePlunger(dt: number): void {
    if (this.autoLaunch > 0) {
      this.autoLaunch -= dt;
      this.pulling = this.autoLaunch > 0.15;
      if (this.autoLaunch <= 0) this.pulling = false;
    }
    if (this.pulling) {
      this.plunger = Math.min(1, this.plunger + dt / 0.9);
      this.plungerSpeed = 0;
      return;
    }
    if (this.plunger > 0.02 && this.plungerSpeed === 0) this.firePlunger();
    // A damped spring back to rest, overshooting a little.
    this.plungerSpeed += (-1000 * this.plunger - 22 * this.plungerSpeed) * dt;
    this.plunger += this.plungerSpeed * dt;
    if (Math.abs(this.plunger) < 0.002 && Math.abs(this.plungerSpeed) < 0.05) {
      this.plunger = this.plungerSpeed = 0;
    }
  }

  private firePlunger(): void {
    const power = this.plunger;
    this.plungerSpeed = -0.001;
    const ball = this.ball;
    const tip = PLUNGER_REST + power * PLUNGER_TRAVEL;
    if (this.phase === 'play' && this.inLane() && ball.y + ball.r >= tip - 4) {
      ball.vy = -(300 + 2250 * power);
      ball.vx = 0;
      this.sfx.launch(power);
    }
  }

  /* ----------------------------------------------------------- Physics */

  private stepBall(h: number): void {
    const ball = this.ball;
    const fromY = ball.y;
    ball.move(h);

    for (const wall of WALLS) {
      const speed = hitCapsule(ball, wall.ax, wall.ay, wall.bx, wall.by, wall.r, wall.bounce);
      if (speed < 0) continue;
      if (wall.kind === 'sling' && speed > 40) this.slingshot(wall.index ?? 0);
      else this.knock(speed);
    }
    for (const post of POSTS) this.knock(hitCircle(ball, post.x, post.y, post.r, post.bounce));
    // The lane gate lets the ball out, but not back in.
    if (sideOf(ball, GATE.ax, GATE.ay, GATE.bx, GATE.by) < 0) {
      this.knock(hitCapsule(ball, GATE.ax, GATE.ay, GATE.bx, GATE.by, 1.5, 0.3));
    }
    for (let i = 0; i < BUMPERS.length; i++) {
      const bumper = BUMPERS[i];
      if (bumper && hitCircle(ball, bumper.x, bumper.y, bumper.r, 0.5) >= 0) this.popBumper(i);
    }
    for (let i = 0; i < TARGETS.length; i++) {
      const target = TARGETS[i];
      if (!target || this.targetsDown[i]) continue;
      const speed = hitCapsule(ball, target.ax, target.ay, target.bx, target.by, target.r, 0.4);
      if (speed > 60) this.dropTarget(i);
      else this.knock(speed);
    }
    for (const flipper of this.flippers) this.knock(flipper.hit(ball));

    // The plunger's tip holds the ball in the lane.
    if (this.inLane()) {
      const tip = PLUNGER_REST + Math.max(0, this.plunger) * PLUNGER_TRAVEL;
      if (ball.y + ball.r > tip) {
        ball.y = tip - ball.r;
        if (ball.vy > 0) ball.vy = 0;
        ball.vx = 0;
      }
    }

    this.switches(fromY);
  }

  /** Switches the ball rolls over: lanes, spinner, saucer, drain. */
  private switches(fromY: number): void {
    const { x, y } = this.ball;
    if (crosses(fromY, y, ROLLOVER_Y)) {
      for (let lane = 0; lane < LANE_GUIDES.length - 1; lane++) {
        if (x > (LANE_GUIDES[lane] ?? 0) && x < (LANE_GUIDES[lane + 1] ?? 0)) this.rollover(lane);
      }
    }
    if (crosses(fromY, y, SPINNER.y) && x > SPINNER.left && x < SPINNER.right) {
      this.spinnerSpeed += Math.abs(this.ball.vy) * 0.045;
      if (this.ball.vy < -500) this.orbitTimer = 2.5;
    }
    if (crosses(fromY, y, LOWER_LANES_Y) && y > fromY) {
      if (x < 42 || x > 358) this.award(1000, 50);
      else if (x < 70 || x > 330) this.award(500, 50);
    }
    if (this.orbitTimer > 0 && x > 360 && y < 240) {
      this.orbitTimer = 0;
      this.award(5000, 500);
      this.say('ORBIT', format(5000), 1.2);
      this.progress(2);
    }
    if (!this.launched && y < LANE_TOP - 12) this.launch();

    const saucerDistance = Math.hypot(x - SAUCER.x, y - SAUCER.y);
    if (saucerDistance < 7 && this.ball.speed < 1100 && this.saucerCooldown <= 0) {
      this.captureSaucer();
    }
    if (y > DRAIN_Y) this.drain();
  }

  private knock(speed: number): void {
    if (speed < 160 || this.knockCooldown > 0) return;
    this.knockCooldown = 0.04;
    this.sfx.knock(this.ball.x, speed);
  }

  private popBumper(i: number): void {
    const bumper = BUMPERS[i];
    if (!bumper || (this.bumperCooldown[i] ?? 0) > 0) return;
    const ball = this.ball;
    const vn = ball.vx * contact.nx + ball.vy * contact.ny;
    if (vn < BUMPER_KICK) {
      ball.vx += contact.nx * (BUMPER_KICK - vn);
      ball.vy += contact.ny * (BUMPER_KICK - vn);
    }
    this.bumperCooldown[i] = 0.1;
    this.bumperFlash[i] = 0.14;
    this.sfx.bumper(bumper.x);
    this.shake.add(1.2);
    this.particles.burst(bumper.x + contact.nx * bumper.r, bumper.y + contact.ny * bumper.r, {
      count: 10,
      speed: [80, 260],
      color: [BUMPER_COLORS[i] ?? '#fff', '#ffffff'],
      size: [1.2, 2.6],
      life: [0.2, 0.45],
      angle: Math.atan2(contact.ny, contact.nx),
      spread: 2.2,
    });
    this.skillTimer = 0;
    this.award(1000, 100);
    this.progress(0);
  }

  private slingshot(side: number): void {
    if ((this.slingCooldown[side] ?? 0) > 0) return;
    const ball = this.ball;
    const vn = ball.vx * contact.nx + ball.vy * contact.ny;
    ball.vx += contact.nx * (SLING_KICK - Math.min(vn, SLING_KICK * 0.5));
    ball.vy += contact.ny * (SLING_KICK - Math.min(vn, SLING_KICK * 0.5));
    this.slingCooldown[side] = 0.12;
    this.slingFlash[side] = 0.12;
    this.sfx.sling(ball.x);
    this.shake.add(1.5);
    this.particles.burst(ball.x - contact.nx * ball.r, ball.y - contact.ny * ball.r, {
      count: 6,
      speed: [60, 180],
      color: ['#ffffff', side ? '#ff5fa2' : '#35c8ff'],
      life: [0.15, 0.3],
    });
    this.award(100, 10);
  }

  private dropTarget(i: number): void {
    const target = TARGETS[i];
    if (!target) return;
    this.targetsDown[i] = true;
    this.sfx.target(target.ax);
    this.particles.burst(target.ax + 4, (target.ay + target.by) / 2, {
      count: 8,
      speed: [60, 200],
      color: ['#ffd23f', '#fff3c4'],
      angle: 0,
      spread: 1.8,
      life: [0.2, 0.4],
    });
    this.award(750, 200);
    this.progress(1);
    if (this.targetsDown.every(Boolean)) {
      this.banks++;
      this.sfx.bankDown();
      this.award(10000, 1000);
      this.targetReset = 1.2;
      if (this.banks % 2 === 0 && !this.extraBallLit) {
        this.extraBallLit = true;
        this.say('EXTRA BALL', 'IS LIT AT THE SAUCER', 2);
      } else {
        this.say('BANK DOWN', format(10000), 1.5);
      }
    }
  }

  private rollover(lane: number): void {
    if ((this.laneCooldown[lane] ?? 0) > 0) return;
    this.laneCooldown[lane] = 0.3;
    this.sfx.rollover(150 + lane * 50);
    if (this.skillTimer > 0) {
      this.skillTimer = 0;
      if (lane === this.skillLane) {
        this.sfx.skillShot();
        this.award(25000, 0);
        this.texts.add(150 + lane * 50, 60, `+${format(25000)}`, '#7cf3ff');
        this.say('SKILL SHOT', format(25000), 2);
      }
    }
    this.award(1000, 300);
    if (this.lanes[lane]) return;
    this.lanes[lane] = true;
    this.progress(4);
    if (this.lanes.every(Boolean)) {
      this.lanes = [false, false, false];
      this.award(5000, 0);
      if (this.multiplier < MULTIPLIERS.length - 1) {
        this.multiplier++;
        this.say('BONUS', `${MULTIPLIERS[this.multiplier] ?? 1}X`, 1.5);
      } else {
        this.say('LANES COMPLETE', format(5000), 1.5);
      }
    }
  }

  private launch(): void {
    this.launched = true;
    this.gateSwing = 1;
    if (this.saveArmed) {
      this.saveArmed = false;
      this.saveTimer = BALL_SAVE;
      this.skillTimer = SKILL_TIME;
      this.skillLane = randInt(0, 2);
    }
  }

  private captureSaucer(): void {
    this.phase = 'saucer';
    this.ball.place(SAUCER.x, SAUCER.y);
    this.saucerTimer = 1.1;
    this.sfx.saucer();
    this.award(5000, 1000);
    this.progress(3);
    if (this.extraBallLit && !this.tilted) {
      this.extraBallLit = false;
      this.extraBalls++;
      this.saucerTimer = 2.2;
      this.sfx.fanfare();
      this.say('EXTRA BALL', 'SHOOT AGAIN', 2.2);
    } else if (!this.message) {
      this.say('DOCKED', format(5000), 1.1);
    }
  }

  private holdSaucer(dt: number): void {
    this.saucerTimer -= dt;
    if (this.saucerTimer > 0) return;
    this.phase = 'play';
    this.saucerCooldown = 0.6;
    this.ball.vx = rand(-420, -340);
    this.ball.vy = rand(-960, -880);
    this.sfx.eject();
    this.shake.add(2);
    this.particles.burst(SAUCER.x, SAUCER.y, {
      count: 12,
      speed: [60, 200],
      color: ['#ff9f43', '#ffffff'],
      life: [0.2, 0.5],
    });
  }

  /* ------------------------------------------------------------- Rules */

  private award(points: number, bonus: number): void {
    if (this.tilted) return;
    this.score.set(this.score.value + points);
    this.bonus += bonus;
  }

  /** Counts towards the current mission when it's the one lit. */
  private progress(kind: number): void {
    if (this.tilted || kind !== this.mission) return;
    this.missionCount++;
    if (this.missionCount >= this.missionGoal()) this.completeMission();
  }

  missionGoal(): number {
    const mission = MISSIONS[this.mission];
    if (!mission) return 1;
    return mission.goal + mission.more * Math.floor(this.missionsDone / MISSIONS.length);
  }

  private completeMission(): void {
    const reward = 25000 * (this.rank + 1);
    this.award(reward, 2500);
    this.missionsDone++;
    this.missionCount = 0;
    this.mission = (this.mission + 1) % MISSIONS.length;
    const promoted = this.rank < RANKS.length - 1;
    if (promoted) this.rank++;
    const rank = RANKS[this.rank] ?? '';
    this.rankName.set(rank);
    if (this.rank === 3 || (promoted && this.rank === RANKS.length - 1)) this.extraBallLit = true;
    this.lightShow = 2;
    this.sfx.fanfare();
    this.shake.add(3);
    this.texts.add(200, 400, `+${format(reward)}`, '#ffd166');
    this.particles.burst(200, 400, {
      count: 40,
      speed: [80, 320],
      color: ['#ffd166', '#ff5fa2', '#7cf3ff', '#ffffff'],
      life: [0.4, 0.9],
    });
    this.say('MISSION COMPLETE', promoted ? `RANK: ${rank}` : format(reward), 2.4);
  }

  private drain(): void {
    this.ball.vx = this.ball.vy = 0;
    if (this.saveTimer > 0 && !this.tilted) {
      this.saveTimer = 0;
      this.ball.place(LANE_X, PLUNGER_REST - this.ball.r - 0.5);
      this.launched = false;
      this.autoLaunch = 0.9;
      this.sfx.save();
      this.say('BALL SAVED', '', 1.6);
      return;
    }
    this.phase = 'drain';
    this.drainTimer = 0;
    this.bonusPaid = false;
    this.saveTimer = 0;
    this.sfx.drain();
    this.sfx.quiet();
  }

  /** The end-of-ball bonus count, then the next ball or Game Over. */
  private countBonus(dt: number): void {
    const before = this.drainTimer;
    this.drainTimer += dt;
    const t = this.drainTimer;
    const multiplier = MULTIPLIERS[this.multiplier] ?? 1;
    const total = this.bonus * multiplier;
    if (this.tilted) {
      if (t > 1.6) this.nextBall();
      return;
    }
    if (t < 0.9) {
      this.say('BONUS', format(Math.round((this.bonus * Math.min(1, t / 0.7)) / 10) * 10), 0.2);
      if (Math.floor(t * 20) !== Math.floor(before * 20) && t < 0.7) this.sfx.bonusTick();
    } else if (t < 1.8) {
      this.say('BONUS X', `${format(this.bonus)} X ${multiplier}`, 0.2);
    } else if (t < 2.8) {
      if (!this.bonusPaid) {
        this.bonusPaid = true;
        this.award(total, 0);
        this.sfx.bonusTick();
      }
      this.say('TOTAL BONUS', format(total), 0.2);
    } else {
      this.nextBall();
    }
  }

  private nextBall(): void {
    this.message = null;
    if (this.extraBalls > 0) {
      this.extraBalls--;
      this.serve();
      this.say('SHOOT AGAIN', `BALL ${this.ballNumber.value}`, 1.6);
      return;
    }
    if (this.ballNumber.value >= BALLS_PER_GAME) {
      this.phase = 'ended';
      this.say('GAME OVER', format(this.score.value), 99);
      this.status.set('over');
      return;
    }
    this.ballNumber.set(this.ballNumber.value + 1);
    this.serve();
    this.say(`BALL ${this.ballNumber.value}`, '', 1.4);
  }

  private timers(dt: number): void {
    countDown(this.bumperFlash, dt);
    countDown(this.bumperCooldown, dt);
    countDown(this.slingFlash, dt);
    countDown(this.slingCooldown, dt);
    countDown(this.laneCooldown, dt);
    this.knockCooldown -= dt;
    this.saucerCooldown -= dt;
    this.orbitTimer = Math.max(0, this.orbitTimer - dt);
    this.skillTimer = Math.max(0, this.skillTimer - dt);
    this.lightShow = Math.max(0, this.lightShow - dt);
    this.gateSwing = Math.max(0, this.gateSwing - dt * 2.5);
    if (this.phase === 'play' && this.launched) this.saveTimer = Math.max(0, this.saveTimer - dt);

    // The spinner winds down; each half turn scores.
    const before = Math.floor(this.spinnerAngle / Math.PI);
    this.spinnerAngle += this.spinnerSpeed * dt;
    this.spinnerSpeed = Math.max(0, this.spinnerSpeed * Math.exp(-1.4 * dt) - 3 * dt);
    if (Math.floor(this.spinnerAngle / Math.PI) !== before) {
      this.sfx.spinner();
      this.award(200, 20);
    }

    if (this.targetReset > 0) {
      this.targetReset -= dt;
      // Pop back up only once the ball is clear of the bank.
      if (this.targetReset <= 0) {
        if (this.ball.x < 90 && this.ball.y > 240 && this.ball.y < 370) this.targetReset = 0.2;
        else this.targetsDown.fill(false);
      }
    }
  }

  private updateTrail(): void {
    for (let i = this.trail.length - 1; i > 0; i--) {
      const point = this.trail[i];
      const newer = this.trail[i - 1];
      if (!point || !newer) continue;
      point.x = newer.x;
      point.y = newer.y;
    }
    const head = this.trail[0];
    if (!head) return;
    head.x = this.ball.x;
    head.y = this.ball.y;
  }

  /* ------------------------------------------------------------ Display */

  private say(top: string, bottom: string, seconds: number): void {
    this.message = { top, bottom, time: seconds };
    this.displayTimer = 0;
  }

  private updateDisplay(dt: number): void {
    if (this.message) {
      this.message.time -= dt;
      if (this.message.time <= 0) this.message = null;
    }
    this.displayTimer -= dt;
    if (this.displayTimer > 0) return;
    this.displayTimer = 0.08;
    if (this.message) {
      this.display.top = this.message.top;
      this.display.bottom = this.message.bottom;
      return;
    }
    this.display.top = format(this.score.value);
    const mission = MISSIONS[this.mission];
    if (this.phase === 'play' && !this.launched && this.inLane()) {
      this.display.bottom = 'HOLD SPACE TO LAUNCH';
    } else if (Math.floor(this.time / 3) % 2 === 0 || !mission) {
      this.display.bottom = `BALL ${this.ballNumber.value}  ${RANKS[this.rank] ?? ''}`;
    } else {
      this.display.bottom = `${mission.hint} ${this.missionCount}/${this.missionGoal()}`;
    }
  }

  render(ctx: CanvasRenderingContext2D, alpha: number): void {
    this.renderer.draw(this, ctx, alpha);
  }
}
