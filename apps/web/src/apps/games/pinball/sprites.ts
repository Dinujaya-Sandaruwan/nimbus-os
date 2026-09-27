/**
 * The table's moving and lighting parts, each painted once and cached:
 * inserts (lamps) lit and unlit, the ball and its shadow, a flipper bat
 * and pop bumper caps.
 */
import { Layer } from '../engine';
import { glow, star } from './art';
import { BALL_RADIUS, FLIPPERS, type Lamp } from './table';

const LABEL_FONT = '700 7px system-ui, sans-serif';

/* --------------------------------------------------------------- Lamps */

function lampPath(ctx: CanvasRenderingContext2D, lamp: Lamp, grow = 0): void {
  const { x, y } = lamp;
  const w = lamp.w + grow * 2;
  const h = lamp.h + grow * 2;
  ctx.beginPath();
  switch (lamp.shape) {
    case 'circle':
      ctx.arc(x, y, w / 2, 0, Math.PI * 2);
      break;
    case 'pill':
      ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
      break;
    case 'rect':
      ctx.roundRect(x - w / 2, y - h / 2, w, h, 2);
      break;
    case 'arrow': {
      const head = y - h / 2 + w * 0.62;
      ctx.moveTo(x, y - h / 2);
      ctx.lineTo(x + w / 2, head);
      ctx.lineTo(x + w * 0.2, head);
      ctx.lineTo(x + w * 0.2, y + h / 2);
      ctx.lineTo(x - w * 0.2, y + h / 2);
      ctx.lineTo(x - w * 0.2, head);
      ctx.lineTo(x - w / 2, head);
      ctx.closePath();
      break;
    }
    case 'chevron':
      ctx.moveTo(x, y - h / 2);
      ctx.lineTo(x + w / 2, y + h / 2 - 7);
      ctx.lineTo(x + w / 2, y + h / 2);
      ctx.lineTo(x, y - h / 2 + 8);
      ctx.lineTo(x - w / 2, y + h / 2);
      ctx.lineTo(x - w / 2, y + h / 2 - 7);
      ctx.closePath();
      break;
  }
}

/** Whether a lamp's label is printed inside it (small ones print beside). */
const labelInside = (lamp: Lamp) => lamp.label && lamp.shape !== 'chevron' && lamp.w >= 20;

function lampLabel(ctx: CanvasRenderingContext2D, lamp: Lamp, color: string): void {
  if (!labelInside(lamp)) return;
  ctx.font = lamp.shape === 'circle' ? '900 9px system-ui, sans-serif' : LABEL_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(lamp.label ?? '', lamp.x, lamp.y + 0.5);
}

/** An insert as it looks unlit: dark coloured plastic set into the art. */
export function paintLampUnlit(ctx: CanvasRenderingContext2D, lamp: Lamp): void {
  lampPath(ctx, lamp, 1.5);
  ctx.fillStyle = 'rgb(0 0 0 / 0.55)';
  ctx.fill();
  lampPath(ctx, lamp);
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = lamp.color;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.28)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  lampLabel(ctx, lamp, 'rgb(255 255 255 / 0.55)');
}

/** A lit insert: a glowing halo round a bright, white-hot centre. */
function paintLampLit(ctx: CanvasRenderingContext2D, lamp: Lamp): void {
  const size = Math.max(lamp.w, lamp.h);
  ctx.save();
  ctx.globalAlpha = 0.55;
  glow(ctx, lamp.x, lamp.y, size * 1.25, lamp.color);
  ctx.restore();
  const fill = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, size * 0.7);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.35, lamp.color);
  fill.addColorStop(1, lamp.color);
  lampPath(ctx, lamp);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.7)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  lampLabel(ctx, lamp, 'rgb(40 8 16 / 0.85)');
}

/** Lit inserts, each cached on its own, drawn over the unlit table. */
export class LitLamp {
  private readonly layer: Layer;
  private readonly box: number;

  constructor(readonly lamp: Lamp) {
    this.box = Math.ceil(Math.max(lamp.w, lamp.h) * 2.6);
    const half = this.box / 2;
    this.layer = new Layer(this.box, this.box, (ctx) => {
      ctx.translate(half - lamp.x, half - lamp.y);
      paintLampLit(ctx, lamp);
    });
  }

  draw(ctx: CanvasRenderingContext2D, alpha: number): void {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = alpha;
    this.layer.draw(ctx, this.lamp.x - this.box / 2, this.lamp.y - this.box / 2);
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------ Sprites */

const BALL_BOX = 30;

/** A polished steel ball reflecting the table's colours. */
export const ballSprite = () =>
  new Layer(BALL_BOX, BALL_BOX, (ctx) => {
    const c = BALL_BOX / 2;
    const r = BALL_RADIUS;
    const body = ctx.createRadialGradient(c - 3, c - 3.5, 0.5, c, c, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.22, '#dfe5ee');
    body.addColorStop(0.55, '#8d97a8');
    body.addColorStop(0.85, '#3a4052');
    body.addColorStop(1, '#16181f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
    // The nebula below reflected in the lower half.
    ctx.save();
    ctx.clip();
    const tint = ctx.createLinearGradient(c - r, c + r, c + r, c);
    tint.addColorStop(0, 'rgb(255 70 160 / 0.4)');
    tint.addColorStop(0.5, 'rgb(120 80 255 / 0.3)');
    tint.addColorStop(1, 'rgb(60 200 255 / 0.25)');
    ctx.fillStyle = tint;
    ctx.fillRect(c - r, c + 1, r * 2, r);
    ctx.restore();
    // Highlights: the light above, and a window's glint.
    ctx.fillStyle = 'rgb(255 255 255 / 0.95)';
    ctx.beginPath();
    ctx.ellipse(c - 3.2, c - 3.8, 2.4, 1.6, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgb(255 255 255 / 0.45)';
    ctx.beginPath();
    ctx.ellipse(c + 3.6, c + 4, 1.2, 0.7, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgb(0 0 0 / 0.35)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(c, c, r - 0.3, 0, Math.PI * 2);
    ctx.stroke();
  });
export const BALL_OFFSET = BALL_BOX / 2;

export const shadowSprite = () =>
  new Layer(BALL_BOX, BALL_BOX, (ctx) => {
    const c = BALL_BOX / 2;
    const shade = ctx.createRadialGradient(c, c, 0, c, c, BALL_RADIUS + 3);
    shade.addColorStop(0, 'rgb(0 0 0 / 0.55)');
    shade.addColorStop(0.6, 'rgb(0 0 0 / 0.3)');
    shade.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, BALL_BOX, BALL_BOX);
  });

const FLIPPER_PAD = 12;
const flipperSpec = FLIPPERS[0] ?? { length: 72, base: 9, tip: 5 };

/** A flipper bat lying along +x from its pivot at (pad, pad). */
export const flipperSprite = () =>
  new Layer(flipperSpec.length + FLIPPER_PAD * 2, FLIPPER_PAD * 2, (ctx) => {
    const { length, base, tip } = flipperSpec;
    ctx.translate(FLIPPER_PAD, FLIPPER_PAD);
    const outline = () => {
      const angle = Math.asin((base - tip) / length);
      ctx.beginPath();
      ctx.arc(0, 0, base, Math.PI / 2 - angle, Math.PI * 1.5 + angle);
      ctx.arc(length, 0, tip, -Math.PI / 2 + angle, Math.PI / 2 - angle);
      ctx.closePath();
    };
    ctx.save();
    ctx.filter = 'blur(1.5px)';
    ctx.translate(2, 3.5);
    outline();
    ctx.fillStyle = 'rgb(0 0 0 / 0.5)';
    ctx.fill();
    ctx.restore();
    // Red rubber round a white bat.
    outline();
    ctx.fillStyle = '#c62828';
    ctx.fill();
    ctx.save();
    ctx.scale(1, 0.72);
    const body = ctx.createLinearGradient(0, -base, 0, base);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.5, '#e6e9f0');
    body.addColorStop(1, '#9aa1b0');
    ctx.fillStyle = body;
    ctx.translate(1, 0);
    const angle = Math.asin((base - tip) / length);
    ctx.beginPath();
    ctx.arc(0, 0, base - 2.5, Math.PI / 2 - angle, Math.PI * 1.5 + angle);
    ctx.arc(length - 2, 0, tip - 2, -Math.PI / 2 + angle, Math.PI / 2 - angle);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgb(255 255 255 / 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(4, -base + 1.2);
    ctx.lineTo(length - 2, -tip + 1);
    ctx.stroke();
    // Pivot bolt.
    const bolt = ctx.createRadialGradient(-1, -1, 0.2, 0, 0, 3.2);
    bolt.addColorStop(0, '#ffffff');
    bolt.addColorStop(1, '#6d7686');
    ctx.fillStyle = bolt;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
  });
export { FLIPPER_PAD };

const CAP_BOX = 64;

/** A pop bumper's cap and chrome ring, lit or not. */
export function bumperCap(color: string, lit: boolean): Layer {
  return new Layer(CAP_BOX, CAP_BOX, (ctx) => {
    const c = CAP_BOX / 2;
    if (lit) glow(ctx, c, c, 31, color);
    // Chrome ring.
    ctx.strokeStyle = '#2a2f38';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(c, c, 19.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = lit ? '#ffffff' : '#c9d2dc';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Cap.
    const cap = ctx.createRadialGradient(c - 5, c - 6, 1, c, c, 17);
    cap.addColorStop(0, lit ? '#ffffff' : 'rgb(255 255 255 / 0.85)');
    cap.addColorStop(0.35, color);
    cap.addColorStop(1, lit ? color : '#1c1024');
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.arc(c, c, 16.5, 0, Math.PI * 2);
    ctx.fill();
    if (!lit) {
      ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
      ctx.fill();
    }
    star(ctx, c, c + 1, 8, lit ? 'rgb(255 255 255 / 0.95)' : 'rgb(255 255 255 / 0.45)');
    ctx.fillStyle = 'rgb(255 255 255 / 0.55)';
    ctx.beginPath();
    ctx.ellipse(c - 6, c - 8, 5, 2.4, -0.6, 0, Math.PI * 2);
    ctx.fill();
  });
}
export const CAP_OFFSET = CAP_BOX / 2;
