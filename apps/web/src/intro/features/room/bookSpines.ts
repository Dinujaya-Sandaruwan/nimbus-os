import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

export type BookKind = 'cloth' | 'jacket' | 'paperback';

export interface ShelfBook {
  title: string;
  author: string;
  kind: BookKind;
  /** Spine colour (the jacket's, on a jacketed book). */
  color: string;
  ink: string;
  /** The cloth boards under a dust jacket, which show where it has slipped. */
  boards?: string;
  font: 'serif' | 'sans' | 'slab' | 'condensed';
  /** Title along the spine (most books), or across it in short lines (fat ones). */
  across?: boolean;
  mark: 'disc' | 'square' | 'leaf' | 'type';
  width: number;
  height: number;
  depth: number;
}

const FONTS: Record<ShelfBook['font'], string> = {
  serif: 'Georgia, "Times New Roman", serif',
  sans: '"Inter Variable", "Helvetica Neue", sans-serif',
  slab: 'Rockwell, "Courier New", serif',
  condensed: '"Arial Narrow", "Helvetica Neue", sans-serif',
};

/** Spine canvas pixels per metre. */
const PPM = 2200;

/** Rubbed-off colour along an edge: a pale, ragged band where hands and shelves wear it. */
function rub(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  strength: number,
) {
  for (let n = 0; n < 60; n++) {
    ctx.fillStyle = `rgba(235,228,212,${strength * rng()})`;
    ctx.fillRect(x + rng() * w, y + rng() * h, 1 + rng() * 3, 1 + rng() * 2);
  }
}

/** The publisher's device at the foot of the spine. */
function mark(ctx: CanvasRenderingContext2D, book: ShelfBook, cx: number, cy: number, r: number) {
  ctx.fillStyle = book.ink;
  ctx.strokeStyle = book.ink;
  ctx.lineWidth = Math.max(1, r * 0.18);
  switch (book.mark) {
    case 'disc':
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'square':
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
      ctx.font = `700 ${r * 1.2}px ${FONTS.sans}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('K', cx, cy + r * 0.05);
      break;
    case 'leaf':
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.5, r, 0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'type':
      ctx.font = `italic 600 ${r * 0.9}px ${FONTS.serif}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Harrow', cx, cy, r * 3.6);
      break;
  }
}

/**
 * A spine as printed and then lived with: the publisher's own type (serif,
 * sans, slab or condensed, along the spine or across it), the author, the
 * device at the foot, rule bands on some, then the wear: head and tail
 * rubbed pale, a faded strip where the sun reaches, reading creases down a
 * paperback's spine and a price sticker someone failed to peel.
 */
export function bookSpineTexture(book: ShelfBook, seed: number): Texture {
  const rng = createRng(seed);
  const width = Math.max(48, Math.round(book.width * PPM));
  const height = Math.round(book.height * PPM);
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = book.color;
  ctx.fillRect(0, 0, width, height);

  // The round of the spine: darker into the joints at each side.
  const round = ctx.createLinearGradient(0, 0, width, 0);
  round.addColorStop(0, 'rgba(0,0,0,0.3)');
  round.addColorStop(0.18, 'rgba(255,255,255,0.05)');
  round.addColorStop(0.5, 'rgba(255,255,255,0.03)');
  round.addColorStop(0.85, 'rgba(0,0,0,0.04)');
  round.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, width, height);

  const family = FONTS[book.font];
  const markY = height - width * 0.75;
  ctx.fillStyle = book.ink;
  if (book.kind !== 'paperback' && rng() > 0.35) {
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, height * 0.06, width, 3);
    ctx.fillRect(0, height * 0.06 + 6, width, 1.5);
    ctx.globalAlpha = 1;
  }

  if (book.across) {
    // Short words stacked across a fat spine.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = book.title.split(' ');
    const size = Math.min(width * 0.2, 30);
    ctx.font = `700 ${size}px ${family}`;
    words.forEach((word, i) => {
      ctx.fillText(word, width / 2, height * 0.16 + i * size * 1.15, width * 0.86);
    });
    ctx.font = `400 ${size * 0.6}px ${family}`;
    ctx.fillText(
      book.author,
      width / 2,
      height * 0.16 + words.length * size * 1.15 + size,
      width * 0.9,
    );
  } else {
    ctx.save();
    ctx.translate(width / 2, height * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'middle';
    const size = Math.min(width * (book.font === 'condensed' ? 0.6 : 0.46), 34);
    const weight = book.font === 'serif' ? 400 : 700;
    const title = book.font === 'serif' ? book.title : book.title.toUpperCase();
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = 'center';
    // Rotated, x runs up the spine from its middle: the title fills the lower half, the author sits above.
    ctx.fillText(title, -height * 0.05, 0, height * 0.42);
    ctx.font = `${book.font === 'serif' ? 'italic ' : ''}400 ${size * 0.62}px ${family}`;
    ctx.textAlign = 'center';
    ctx.globalAlpha = 0.85;
    ctx.fillText(book.author, height * 0.3, 0, height * 0.22);
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  mark(ctx, book, width / 2, markY, width * 0.24);

  // Wear: head and tail rubbed through to the board, the edges scuffed.
  const strength = book.kind === 'paperback' ? 0.55 : 0.35;
  rub(ctx, rng, 0, 0, width, 5, strength);
  rub(ctx, rng, 0, height - 5, width, 5, strength);
  rub(ctx, rng, 0, 0, 3, height, strength * 0.6);
  rub(ctx, rng, width - 3, 0, 3, height, strength * 0.6);
  // Sun from the window has faded the top of every spine a little.
  const sun = ctx.createLinearGradient(0, 0, 0, height * 0.5);
  sun.addColorStop(0, 'rgba(225,215,195,0.12)');
  sun.addColorStop(1, 'rgba(225,215,195,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, width, height);

  if (book.kind === 'paperback') {
    // Reading creases: pale cracks running down the spine where it was bent open.
    for (let n = 0; n < 4 + Math.floor(rng() * 4); n++) {
      const x = width * (0.2 + rng() * 0.6);
      const y0 = height * (0.08 + rng() * 0.4);
      ctx.strokeStyle = `rgba(240,236,226,${0.35 + rng() * 0.35})`;
      ctx.lineWidth = 0.8 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + (rng() - 0.5) * 3, y0 + height * (0.2 + rng() * 0.4));
      ctx.stroke();
    }
    // Half a price sticker, torn off with a pale tacky patch left behind.
    if (rng() > 0.4) {
      ctx.fillStyle = 'rgba(236,230,214,0.85)';
      ctx.fillRect(width * 0.12, height * 0.88, width * 0.76, height * 0.025);
      ctx.fillStyle = 'rgba(120,110,90,0.25)';
      ctx.fillRect(width * 0.12, height * 0.905, width * 0.76, height * 0.012);
    }
  }
  return canvasTexture(canvas);
}
