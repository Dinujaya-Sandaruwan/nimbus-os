/**
 * Draws a Space Pinball table each frame: the cached playfield, the lit
 * inserts over it, the moving parts, the ball and flippers, then the
 * plastics and apron above them, and the dot-matrix display.
 */
import { Layer } from '../engine';
import { DotMatrix } from './dmd';
import type { PinballGame } from './model';
import { DMD_BOX, paintPlayfield, paintTop } from './paint';
import {
  BALL_OFFSET,
  CAP_OFFSET,
  FLIPPER_PAD,
  LitLamp,
  ballSprite,
  bumperCap,
  flipperSprite,
  shadowSprite,
} from './sprites';
import {
  APRON_Y,
  BUMPER_COLORS,
  BUMPERS,
  GATE,
  HEIGHT,
  LAMPS,
  LANE_WALL,
  LANE_X,
  PLUNGER_REST,
  PLUNGER_TRAVEL,
  RIGHT_WALL,
  SLING_LEFT,
  SLING_RIGHT,
  SPINNER,
  TARGETS,
  WIDTH,
  type Lamp,
} from './table';

const lit = (lamps: Lamp[]) => lamps.map((lamp) => new LitLamp(lamp));
const GATE_LENGTH = Math.hypot(GATE.bx - GATE.ax, GATE.by - GATE.ay);
const GATE_ANGLE = Math.atan2(GATE.by - GATE.ay, GATE.bx - GATE.ax);

/** Each sling's kicking face, from its top corner to the one by the flipper. */
const SLING_FACES = [SLING_LEFT, SLING_RIGHT].map((points, i) => {
  const [tx = 0, ty = 0] = points[0] ?? [];
  const [cx = 0, cy = 0] = points[2] ?? [];
  const length = Math.hypot(cx - tx, cy - ty);
  // The face's outward normal, towards the middle of the table.
  const side = i === 0 ? 1 : -1;
  return {
    tx,
    ty,
    cx,
    cy,
    nx: ((cy - ty) / length) * side,
    ny: (-(cx - tx) / length) * side,
    color: i === 0 ? '#9ef0ff' : '#ffb3d6',
  };
});

export class TableRenderer {
  private readonly playfield = new Layer(WIDTH, HEIGHT, paintPlayfield);
  private readonly top = new Layer(WIDTH, HEIGHT, paintTop);
  private readonly dmd = new DotMatrix();
  private readonly ball = ballSprite();
  private readonly shadow = shadowSprite();
  private readonly flipper = flipperSprite();
  private readonly caps = BUMPER_COLORS.map((color) => ({
    off: bumperCap(color, false),
    on: bumperCap(color, true),
  }));
  private readonly lanes = lit(LAMPS.lanes);
  private readonly targets = lit(LAMPS.targets);
  private readonly orbit = new LitLamp(LAMPS.orbit);
  private readonly dock = new LitLamp(LAMPS.dock);
  private readonly extraBall = new LitLamp(LAMPS.extraBall);
  private readonly missions = lit(LAMPS.missions);
  private readonly ranks = lit(LAMPS.ranks);
  private readonly multipliers = lit(LAMPS.multipliers);
  private readonly shootAgain = new LitLamp(LAMPS.shootAgain);
  /** Every lamp in one list, for the light show's chase. */
  private readonly everyLamp = [
    ...this.lanes,
    ...this.targets,
    this.orbit,
    this.dock,
    this.extraBall,
    ...this.missions,
    ...this.ranks,
    ...this.multipliers,
    this.shootAgain,
  ];

  draw(game: PinballGame, ctx: CanvasRenderingContext2D, alpha: number): void {
    ctx.fillStyle = '#07070b';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    game.shake.apply(ctx);
    this.playfield.draw(ctx);
    if (!game.tilted) this.drawLamps(game, ctx);
    this.drawTargets(game, ctx);
    this.drawSpinner(game, ctx);
    this.drawGate(game, ctx);
    this.drawBumpers(game, ctx);
    this.drawSlings(game, ctx);
    this.drawPlunger(game, ctx);
    this.drawBall(game, ctx, alpha);
    this.drawFlippers(game, ctx, alpha);
    if (game.tilted) {
      ctx.fillStyle = 'rgb(0 0 8 / 0.4)';
      ctx.fillRect(0, 0, WIDTH, APRON_Y);
    }
    this.top.draw(ctx);
    this.dmd.show(game.display.top, game.display.bottom);
    this.dmd.draw(ctx, DMD_BOX.x, DMD_BOX.y);
    game.particles.draw(ctx);
    game.texts.draw(ctx);
    ctx.restore();
  }

  private drawLamps(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    if (game.lightShow > 0) {
      const step = Math.floor(game.time * 18);
      for (let i = 0; i < this.everyLamp.length; i++) {
        this.everyLamp[i]?.draw(ctx, (i + step) % 4 === 0 ? 1 : 0.15);
      }
      return;
    }
    const blink = Math.floor(game.time * 5) % 2 === 0 ? 1 : 0.15;
    const slow = Math.floor(game.time * 2.5) % 2 === 0 ? 1 : 0;
    for (let i = 0; i < this.lanes.length; i++) {
      const skill = game.skillTimer > 0 && i === game.skillLane;
      this.lanes[i]?.draw(ctx, skill ? blink : game.lanes[i] ? 1 : 0);
    }
    for (let i = 0; i < this.targets.length; i++) {
      this.targets[i]?.draw(ctx, game.targetsDown[i] ? 1 : 0);
    }
    const orbitLit = game.orbitTimer > 0 ? blink : game.mission === 2 ? slow : 0;
    this.orbit.draw(ctx, orbitLit);
    this.dock.draw(ctx, game.extraBallLit || game.mission === 3 ? slow : 0);
    this.extraBall.draw(ctx, game.extraBallLit ? blink : 0);
    for (let i = 0; i < this.missions.length; i++) {
      this.missions[i]?.draw(ctx, i < game.mission ? 1 : i === game.mission ? slow : 0);
    }
    for (let i = 0; i < this.ranks.length; i++) {
      this.ranks[i]?.draw(ctx, i <= game.rank ? 1 : 0);
    }
    for (let i = 0; i < this.multipliers.length; i++) {
      this.multipliers[i]?.draw(ctx, i < game.multiplier ? 1 : 0);
    }
    this.shootAgain.draw(ctx, game.extraBalls > 0 ? 1 : game.saveTimer > 0 ? blink : 0);
  }

  private drawTargets(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < TARGETS.length; i++) {
      const target = TARGETS[i];
      if (!target || game.targetsDown[i]) continue;
      const top = target.ay - target.r;
      const height = target.by - target.ay + target.r * 2;
      ctx.fillStyle = '#b8860b';
      ctx.fillRect(target.ax - 3, top, 7, height);
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(target.ax + 1, top, 3, height);
      ctx.fillStyle = 'rgb(255 255 255 / 0.6)';
      ctx.fillRect(target.ax + 3, top + 1, 1, height - 2);
    }
  }

  private drawSpinner(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    const { y, left, right } = SPINNER;
    // The flag turns about its wire: from above it narrows and widens.
    const face = Math.cos(game.spinnerAngle);
    const half = Math.max(0.6, Math.abs(face) * 5);
    ctx.fillStyle = face > 0 ? '#dfe6ee' : '#7d8796';
    ctx.fillRect(left + 4, y - half, right - left - 8, half * 2);
    ctx.fillStyle = face > 0 ? '#4dff9a' : '#1f7a4a';
    ctx.fillRect(left + 8, y - half * 0.4, right - left - 16, half * 0.8);
  }

  private drawGate(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    const angle = GATE_ANGLE - game.gateSwing * 0.9;
    ctx.strokeStyle = '#c9d2dc';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(GATE.ax, GATE.ay);
    ctx.lineTo(GATE.ax + Math.cos(angle) * GATE_LENGTH, GATE.ay + Math.sin(angle) * GATE_LENGTH);
    ctx.stroke();
  }

  private drawBumpers(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < BUMPERS.length; i++) {
      const bumper = BUMPERS[i];
      const caps = this.caps[i];
      if (!bumper || !caps) continue;
      const flash = (game.bumperFlash[i] ?? 0) > 0 && !game.tilted;
      if (flash) {
        // The cap dips as the bumper fires.
        ctx.save();
        ctx.translate(bumper.x, bumper.y);
        ctx.scale(0.93, 0.93);
        caps.on.draw(ctx, -CAP_OFFSET, -CAP_OFFSET);
        ctx.restore();
      } else {
        caps.off.draw(ctx, bumper.x - CAP_OFFSET, bumper.y - CAP_OFFSET);
      }
    }
  }

  private drawSlings(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < SLING_FACES.length; i++) {
      const flash = game.slingFlash[i] ?? 0;
      const face = SLING_FACES[i];
      if (flash <= 0 || !face) continue;
      // The rubber kicks out, bowed towards the ball.
      const bow = flash * 60;
      ctx.strokeStyle = face.color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(face.tx, face.ty);
      ctx.quadraticCurveTo(
        (face.tx + face.cx) / 2 + face.nx * bow,
        (face.ty + face.cy) / 2 + face.ny * bow,
        face.cx,
        face.cy,
      );
      ctx.stroke();
    }
  }

  private drawPlunger(game: PinballGame, ctx: CanvasRenderingContext2D): void {
    const tip = PLUNGER_REST + Math.max(-0.3, game.plunger) * PLUNGER_TRAVEL;
    // Spring coils between the tip and the housing, squeezed as it's drawn.
    const from = tip + 9;
    const span = APRON_Y - from;
    const turns = 14;
    ctx.strokeStyle = '#9aa3b2';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(LANE_X, from);
    for (let i = 1; i <= turns; i++) {
      ctx.lineTo(LANE_X + (i % 2 ? 6 : -6), from + (span * i) / turns);
    }
    ctx.stroke();
    ctx.fillStyle = '#c9d2dc';
    ctx.fillRect(LANE_X - 1.5, tip, 3, APRON_Y - tip);
    // The tip: a rubber-faced block across the lane.
    ctx.fillStyle = '#e8edf3';
    ctx.beginPath();
    ctx.roundRect(LANE_WALL + 4, tip, RIGHT_WALL - LANE_WALL - 8, 9, 2);
    ctx.fill();
    ctx.fillStyle = '#26282f';
    ctx.fillRect(LANE_WALL + 4, tip, RIGHT_WALL - LANE_WALL - 8, 2.5);
  }

  private drawBall(game: PinballGame, ctx: CanvasRenderingContext2D, alpha: number): void {
    const ball = game.ball;
    const x = ball.px + (ball.x - ball.px) * alpha;
    const y = ball.py + (ball.y - ball.py) * alpha;
    if (y > APRON_Y + 20 || game.phase === 'drain' || game.phase === 'ended') return;
    this.shadow.draw(ctx, x - BALL_OFFSET + 3, y - BALL_OFFSET + 4);
    // A faint trail when the ball is really moving.
    if (ball.speed > 700 && game.phase === 'play') {
      const count = game.trail.length;
      for (let i = count - 1; i >= 1; i--) {
        const point = game.trail[i];
        if (!point) continue;
        ctx.globalAlpha = 0.2 * (1 - i / count);
        this.ball.draw(ctx, point.x - BALL_OFFSET, point.y - BALL_OFFSET);
      }
      ctx.globalAlpha = 1;
    }
    this.ball.draw(ctx, x - BALL_OFFSET, y - BALL_OFFSET);
  }

  private drawFlippers(game: PinballGame, ctx: CanvasRenderingContext2D, alpha: number): void {
    for (let i = 0; i < game.flippers.length; i++) {
      const flipper = game.flippers[i];
      if (!flipper) continue;
      const angle = flipper.prevAngle + (flipper.angle - flipper.prevAngle) * alpha;
      ctx.save();
      ctx.translate(flipper.spec.x, flipper.spec.y);
      ctx.rotate(angle);
      // The right bat is the left one mirrored, so its shading matches.
      if (i === 1) ctx.scale(1, -1);
      this.flipper.draw(ctx, -FLIPPER_PAD, -FLIPPER_PAD);
      ctx.restore();
    }
  }
}
