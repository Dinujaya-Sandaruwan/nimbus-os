import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Cover canvas height; tall enough that the title stays sharp right up at the shelf. */
const HEIGHT = 1024;

const DISPLAY = 'Didot, "Bodoni 72", "Times New Roman", Times, serif';
const TEXT = '"Times New Roman", Times, Georgia, serif';

const RED = '#d4401f';
const BLUE = '#2a3d8f';
const GOLD = '#d8b566';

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

/** Printed card: the ink a little uneven, darker towards the edges. */
function field(ctx: CanvasRenderingContext2D, w: number, h: number, rng: () => number) {
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, w, h);
  const shade = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h / 2, h * 0.75);
  shade.addColorStop(0, 'rgba(255,140,90,0.12)');
  shade.addColorStop(0.65, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(60,8,0,0.28)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  for (let n = 0; n < 700; n++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,190,150,0.035)' : 'rgba(70,10,0,0.04)';
    ctx.fillRect(rng() * w, rng() * h, 2 + rng() * 20, 1 + rng() * 1.5);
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
 * The front cover of The 48 Laws of Power, in the colours its paperback is
 * known by: a red-orange card with a deep blue band down the middle and the
 * title in gold, POWER stacked a letter at a time. Drawn here, not a picture
 * of the printed cover, with no publisher's mark or seal. `aspect` is width
 * over height.
 */
export function powerCoverTexture(aspect: number): Texture {
  const h = HEIGHT;
  const w = Math.round(h * aspect);
  const cx = w / 2;
  const { canvas, ctx } = createCanvas(w, h);
  const rng = createRng(48);
  field(ctx, w, h, rng);

  const band = w * 0.36;
  ctx.fillStyle = BLUE;
  ctx.fillRect(cx - band / 2, 0, band, h);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = GOLD;
  ctx.font = `600 27px ${TEXT}`;
  ctx.fillText('THE 48 LAWS OF', cx, 60, band - 20);

  ctx.font = `500 168px ${DISPLAY}`;
  Array.from('POWER').forEach((letter, index) => {
    ctx.fillText(letter, cx, 226 + index * 160, band - 16);
  });

  ctx.font = `600 28px ${TEXT}`;
  spaced(ctx, 'ROBERT', cx, 950, 3);
  spaced(ctx, 'GREENE', cx, 986, 3);
  wear(ctx, w, h, rng);
  return canvasTexture(canvas);
}
