import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Cover canvas height; tall enough that the title stays sharp right up at the shelf. */
const HEIGHT = 1024;

/** Lining figures (Georgia's old-style 4 would drop below the 8). */
const DISPLAY = 'Didot, "Bodoni 72", "Times New Roman", Times, serif';
const TEXT = '"Times New Roman", Times, Georgia, serif';

const INK = '#1b1714';
const RED = '#a5201c';

/** Text centred on x with extra space between the letters, measured by hand for every browser. */
function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number) {
  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + gap * (chars.length - 1);
  let cursor = x - total / 2;
  ctx.textAlign = 'left';
  chars.forEach((c, i) => {
    ctx.fillText(c, cursor, y);
    cursor += (widths[i] ?? 0) + gap;
  });
  ctx.textAlign = 'center';
}

/** Aged paper: a warm cream that browns towards the edges, flecked and faintly fibrous. */
function parchment(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = '#ecdcb6';
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.08, w * 0.5, h * 0.5, h * 0.72);
  glow.addColorStop(0, 'rgba(250,240,214,0.75)');
  glow.addColorStop(0.6, 'rgba(236,220,182,0)');
  glow.addColorStop(1, 'rgba(150,108,58,0.38)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  // Long, faint fibres and mottling.
  for (let n = 0; n < 900; n++) {
    const dark = rng() > 0.45;
    ctx.fillStyle = dark
      ? `rgba(130,96,54,${0.04 + rng() * 0.06})`
      : `rgba(255,248,228,${0.05 + rng() * 0.08})`;
    ctx.fillRect(rng() * w, rng() * h, 2 + rng() * 26, 1 + rng() * 1.6);
  }
  // Foxing: a few small brown spots.
  for (let n = 0; n < 26; n++) {
    const r = 1.5 + rng() * 5;
    ctx.fillStyle = `rgba(140,92,40,${0.08 + rng() * 0.14})`;
    ctx.beginPath();
    ctx.arc(rng() * w, rng() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Thin black rules either side of a red one, with a small diamond at each corner. */
function border(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rule = (inset: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  };
  rule(30, INK, 3);
  rule(40, RED, 5);
  rule(50, INK, 1.6);
  ctx.fillStyle = RED;
  for (const [x, y] of [
    [40, 40],
    [w - 40, 40],
    [40, h - 40],
    [w - 40, h - 40],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y - 13);
    ctx.lineTo(x + 13, y);
    ctx.lineTo(x, y + 13);
    ctx.lineTo(x - 13, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** A thin rule with a lozenge in its middle, between the lines of type. */
function divider(ctx: CanvasRenderingContext2D, cx: number, y: number, half: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - half, y);
  ctx.lineTo(cx - 14, y);
  ctx.moveTo(cx + 14, y);
  ctx.lineTo(cx + half, y);
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(cx, y - 7);
  ctx.lineTo(cx + 9, y);
  ctx.lineTo(cx, y + 7);
  ctx.lineTo(cx - 9, y);
  ctx.closePath();
  ctx.fill();
}

/** A laurel wreath, open at the top, around a small red crown: the classical device at the foot. */
function emblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  for (const side of [-1, 1]) {
    // The stem sweeps up from the tie at the bottom, leaves alternating out and in.
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI / 2, Math.PI / 2 + side * 2.4, side < 0);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const a = Math.PI / 2 + side * (0.35 + i * 0.3);
      const out = i % 2 === 0 ? 1 : -1;
      const x = cx + Math.cos(a) * (r + out * 7);
      const y = cy + Math.sin(a) * (r + out * 7);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + (side * Math.PI) / 2 + out * side * 0.5);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.5, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // The ribbon tying the two branches.
  ctx.beginPath();
  ctx.arc(cx, cy + r, 5, 0, Math.PI * 2);
  ctx.fill();
  // A three-pointed crown inside.
  const s = r * 0.52;
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.moveTo(cx - s, cy + s * 0.55);
  ctx.lineTo(cx - s, cy - s * 0.35);
  ctx.lineTo(cx - s * 0.5, cy + s * 0.05);
  ctx.lineTo(cx, cy - s * 0.6);
  ctx.lineTo(cx + s * 0.5, cy + s * 0.05);
  ctx.lineTo(cx + s, cy - s * 0.35);
  ctx.lineTo(cx + s, cy + s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(cx - s, cy + s * 0.55, s * 2, s * 0.22);
  for (const x of [-s, 0, s]) {
    ctx.beginPath();
    ctx.arc(cx + x, cy - (x === 0 ? s * 0.6 : s * 0.35) - 5, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Handling: corners and edges rubbed pale, a soft crease across one corner. */
function wear(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  for (let n = 0; n < 260; n++) {
    const edge = Math.floor(rng() * 4);
    const along = rng();
    const x = edge === 0 ? rng() * 6 : edge === 1 ? w - rng() * 6 : along * w;
    const y = edge === 2 ? rng() * 6 : edge === 3 ? h - rng() * 6 : along * h;
    ctx.fillStyle = `rgba(250,244,230,${0.25 + rng() * 0.4})`;
    ctx.fillRect(x, y, 1 + rng() * 3, 1 + rng() * 3);
  }
  ctx.strokeStyle = 'rgba(255,250,236,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w - 70, h);
  ctx.lineTo(w, h - 52);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(110,80,40,0.18)';
  ctx.beginPath();
  ctx.moveTo(w - 68, h);
  ctx.lineTo(w, h - 50);
  ctx.stroke();
}

/**
 * The front cover of The 48 Laws of Power, drawn in the spirit of the
 * familiar paperback rather than copied from it: aged parchment inside a
 * thin black and red frame, the author across the head, the title in big
 * high-contrast serif with a red 48 filling the middle, and a laurel-wreathed
 * crown at the foot. `aspect` is width over height.
 */
export function powerCoverTexture(aspect: number): Texture {
  const h = HEIGHT;
  const w = Math.round(h * aspect);
  const cx = w / 2;
  const { canvas, ctx } = createCanvas(w, h);
  const rng = createRng(48);
  parchment(ctx, w, h, rng);
  border(ctx, w, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `600 46px ${TEXT}`;
  spaced(ctx, 'ROBERT GREENE', cx, 140, 7);
  divider(ctx, cx, 180, w * 0.3);

  // THE in red, setting up the 48 beneath it.
  ctx.fillStyle = RED;
  ctx.font = `600 58px ${DISPLAY}`;
  spaced(ctx, 'THE', cx, 262, 14);

  // The 48, red with a black keyline and a faint drop shadow, as large as the frame allows.
  ctx.font = `700 330px ${DISPLAY}`;
  ctx.fillStyle = 'rgba(60,30,20,0.28)';
  ctx.fillText('48', cx + 6, 556 + 6, w - 150);
  ctx.fillStyle = RED;
  ctx.fillText('48', cx, 556, w - 150);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.strokeText('48', cx, 556, w - 150);

  ctx.fillStyle = INK;
  ctx.font = `600 86px ${DISPLAY}`;
  spaced(ctx, 'LAWS OF', cx, 664, 10);
  ctx.font = `700 118px ${DISPLAY}`;
  spaced(ctx, 'POWER', cx, 782, 8);

  divider(ctx, cx, 822, w * 0.3);
  emblem(ctx, cx, 898, 52);
  wear(ctx, w, h, rng);
  return canvasTexture(canvas);
}
