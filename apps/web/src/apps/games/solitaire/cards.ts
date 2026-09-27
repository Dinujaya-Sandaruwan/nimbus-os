/**
 * The cards' artwork: faces with corner indices, pips laid out as on a
 * printed deck and portraits for the court cards, a patterned back, and
 * soft shadows. Each picture is painted once, at the canvas's resolution,
 * into its own small canvas; frames just copy them.
 */
import { isRed, rankOf, suitOf, type Suit } from './rules';

export const CARD_W = 80;
export const CARD_H = 112;
export const RADIUS = 7;

const RED = '#c21f2b';
const BLACK = '#18191d';
const GOLD = '#c9982c';
const SERIF = "Georgia, 'Times New Roman', serif";
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A suit symbol `size` units tall, centred on (x, y). */
export function drawSuit(
  ctx: CanvasRenderingContext2D,
  suit: Suit,
  x: number,
  y: number,
  size: number,
  flip = false,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 20, size / 20);
  if (flip) ctx.rotate(Math.PI);
  ctx.beginPath();
  if (suit === 1) {
    // Heart.
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-4, 5, -10, 1, -10, -4);
    ctx.bezierCurveTo(-10, -8, -7, -10, -5, -10);
    ctx.bezierCurveTo(-2.5, -10, -0.8, -8.5, 0, -6.5);
    ctx.bezierCurveTo(0.8, -8.5, 2.5, -10, 5, -10);
    ctx.bezierCurveTo(7, -10, 10, -8, 10, -4);
    ctx.bezierCurveTo(10, 1, 4, 5, 0, 9);
  } else if (suit === 2) {
    // Diamond, with gently bowed sides.
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(3.2, -4, 7.5, 0);
    ctx.quadraticCurveTo(3.2, 4, 0, 10);
    ctx.quadraticCurveTo(-3.2, 4, -7.5, 0);
    ctx.quadraticCurveTo(-3.2, -4, 0, -10);
  } else if (suit === 0) {
    // Spade: an upturned heart on a flared stem.
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(-3, -6, -10, -2, -10, 2.5);
    ctx.bezierCurveTo(-10, 6, -7.5, 7.5, -5.2, 7.5);
    ctx.bezierCurveTo(-3.2, 7.5, -1.6, 6.5, -0.9, 5.2);
    ctx.quadraticCurveTo(-1.4, 8.5, -4, 10);
    ctx.lineTo(4, 10);
    ctx.quadraticCurveTo(1.4, 8.5, 0.9, 5.2);
    ctx.bezierCurveTo(1.6, 6.5, 3.2, 7.5, 5.2, 7.5);
    ctx.bezierCurveTo(7.5, 7.5, 10, 6, 10, 2.5);
    ctx.bezierCurveTo(10, -2, 3, -6, 0, -10);
  } else {
    // Club: three leaves on a flared stem.
    ctx.arc(0, -5, 4.9, 0, Math.PI * 2);
    ctx.moveTo(-0.3, 2.5);
    ctx.arc(-5.2, 2.5, 4.9, 0, Math.PI * 2);
    ctx.moveTo(10.1, 2.5);
    ctx.arc(5.2, 2.5, 4.9, 0, Math.PI * 2);
    ctx.moveTo(-1.8, 0);
    ctx.lineTo(1.8, 0);
    ctx.quadraticCurveTo(1.2, 7.5, 4, 10);
    ctx.lineTo(-4, 10);
    ctx.quadraticCurveTo(-1.2, 7.5, -1.8, 0);
  }
  ctx.fill();
  ctx.restore();
}

/** Where the pips of 2–10 sit, as (column, row) fractions of the pip area. */
const PIPS: Record<number, [number, number][]> = {
  2: [
    [0.5, 0],
    [0.5, 1],
  ],
  3: [
    [0.5, 0],
    [0.5, 0.5],
    [0.5, 1],
  ],
  4: [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  5: [
    [0, 0],
    [1, 0],
    [0.5, 0.5],
    [0, 1],
    [1, 1],
  ],
  6: [
    [0, 0],
    [1, 0],
    [0, 0.5],
    [1, 0.5],
    [0, 1],
    [1, 1],
  ],
  7: [
    [0, 0],
    [1, 0],
    [0.5, 0.25],
    [0, 0.5],
    [1, 0.5],
    [0, 1],
    [1, 1],
  ],
  8: [
    [0, 0],
    [1, 0],
    [0.5, 0.25],
    [0, 0.5],
    [1, 0.5],
    [0.5, 0.75],
    [0, 1],
    [1, 1],
  ],
  9: [
    [0, 0],
    [1, 0],
    [0, 1 / 3],
    [1, 1 / 3],
    [0.5, 0.5],
    [0, 2 / 3],
    [1, 2 / 3],
    [0, 1],
    [1, 1],
  ],
  10: [
    [0, 0],
    [1, 0],
    [0.5, 1 / 6],
    [0, 1 / 3],
    [1, 1 / 3],
    [0, 2 / 3],
    [1, 2 / 3],
    [0.5, 5 / 6],
    [0, 1],
    [1, 1],
  ],
};

function paper(ctx: CanvasRenderingContext2D): void {
  roundRect(ctx, 0.5, 0.5, CARD_W - 1, CARD_H - 1, RADIUS);
  const face = ctx.createLinearGradient(0, 0, CARD_W * 0.4, CARD_H);
  face.addColorStop(0, '#ffffff');
  face.addColorStop(1, '#f1efe8');
  ctx.fillStyle = face;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgb(0 0 0 / 0.28)';
  ctx.stroke();
}

function corner(ctx: CanvasRenderingContext2D, card: number, color: string): void {
  const rank = RANKS[rankOf(card)] ?? '';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${rank === '10' ? 15 : 17}px ${SERIF}`;
  ctx.save();
  ctx.translate(10.5, 18);
  if (rank === '10') ctx.scale(0.82, 1);
  ctx.fillText(rank, 0, 0);
  ctx.restore();
  drawSuit(ctx, suitOf(card), 10.5, 27, 10);
}

/** A card's face, painted in card units. */
export function paintFace(ctx: CanvasRenderingContext2D, card: number): void {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const color = isRed(card) ? RED : BLACK;
  paper(ctx);
  corner(ctx, card, color);
  ctx.save();
  ctx.translate(CARD_W, CARD_H);
  ctx.rotate(Math.PI);
  corner(ctx, card, color);
  ctx.restore();

  ctx.fillStyle = color;
  if (rank === 1) {
    const size = suit === 0 ? 46 : 34;
    if (suit === 0) {
      // The ace of spades gets a ring of ornament.
      ctx.save();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(CARD_W / 2, CARD_H / 2, 29, 33, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([1.5, 3]);
      ctx.beginPath();
      ctx.ellipse(CARD_W / 2, CARD_H / 2, 25.5, 29.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    drawSuit(ctx, suit, CARD_W / 2, CARD_H / 2, size);
  } else if (rank <= 10) {
    const left = 25;
    const right = CARD_W - 25;
    const top = 21;
    const bottom = CARD_H - 21;
    for (const [col, row] of PIPS[rank] ?? []) {
      const x = left + (right - left) * col;
      const y = top + (bottom - top) * row;
      drawSuit(ctx, suit, x, y, 15, row > 0.5);
    }
  } else {
    court(ctx, card);
  }
}

/** Robe colours for the jack, queen and king. */
const ROBES: Record<number, [string, string]> = {
  11: ['#2f6f3a', '#1d4a26'],
  12: ['#2d4f9e', '#1c336d'],
  13: ['#a8252f', '#6f141b'],
};

/**
 * A court card: a framed, double-ended portrait of an original figure,
 * the king crowned and bearded, the queen in a tiara, the jack in a
 * feathered cap.
 */
function court(ctx: CanvasRenderingContext2D, card: number): void {
  const rank = rankOf(card);
  const suit = suitOf(card);
  const x = 17;
  const y = 14;
  const w = CARD_W - 34;
  const h = CARD_H - 28;

  ctx.save();
  roundRect(ctx, x, y, w, h, 3);
  const bg = ctx.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, '#fbf1d6');
  bg.addColorStop(0.5, '#f3e2b5');
  bg.addColorStop(1, '#fbf1d6');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.clip();

  for (const flip of [false, true]) {
    ctx.save();
    if (flip) {
      ctx.translate(CARD_W, CARD_H);
      ctx.rotate(Math.PI);
    }
    ctx.beginPath();
    ctx.rect(x, y, w, h / 2);
    ctx.clip();
    ctx.translate(x + w / 2, y);
    figure(ctx, rank, suit);
    ctx.restore();
  }

  // The dividing line, with the suit where the halves meet.
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + h / 2);
  ctx.lineTo(x + w, y + h / 2);
  ctx.stroke();
  ctx.restore();

  roundRect(ctx, x, y, w, h, 3);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  roundRect(ctx, x + 2, y + 2, w - 4, h - 4, 2);
  ctx.strokeStyle = 'rgb(201 152 44 / 0.45)';
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

/** Half a court figure, in a box 46 wide centred on x = 0, from y = 0 down to 42. */
function figure(ctx: CanvasRenderingContext2D, rank: number, suit: Suit): void {
  const [robe, dark] = ROBES[rank] ?? ['#555', '#333'];
  const pip = suit === 1 || suit === 2 ? RED : BLACK;

  // Shoulders and robe, with a gold trim and the suit on the chest.
  ctx.beginPath();
  ctx.moveTo(-22, 44);
  ctx.quadraticCurveTo(-21, 29, -8, 27);
  ctx.lineTo(8, 27);
  ctx.quadraticCurveTo(21, 29, 22, 44);
  ctx.closePath();
  const cloth = ctx.createLinearGradient(-20, 0, 20, 0);
  cloth.addColorStop(0, dark);
  cloth.addColorStop(0.5, robe);
  cloth.addColorStop(1, dark);
  ctx.fillStyle = cloth;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-8, 27);
  ctx.lineTo(0, 37);
  ctx.lineTo(8, 27);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fbf1d6';
  ctx.beginPath();
  ctx.arc(-13, 37, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pip;
  drawSuit(ctx, suit, -13, 37, 6.5);

  // Hair behind the head (the queen's falls to her shoulders).
  const hair = rank === 13 ? '#7a5a3a' : rank === 12 ? '#6b3b1f' : '#3e2a1c';
  if (rank === 12) {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(0, 20, 9.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Neck and face.
  ctx.fillStyle = '#efc49a';
  ctx.fillRect(-2.6, 22, 5.2, 6);
  ctx.beginPath();
  ctx.ellipse(0, 17, 6.4, 7.6, 0, 0, Math.PI * 2);
  const skin = ctx.createRadialGradient(-2, 15, 1, 0, 17, 8);
  skin.addColorStop(0, '#f8dcbc');
  skin.addColorStop(1, '#e7b88a');
  ctx.fillStyle = skin;
  ctx.fill();

  if (rank === 13) {
    // Beard and moustache.
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-6.2, 17);
    ctx.quadraticCurveTo(-6, 27, 0, 29);
    ctx.quadraticCurveTo(6, 27, 6.2, 17);
    ctx.quadraticCurveTo(3, 22.5, 0, 22.5);
    ctx.quadraticCurveTo(-3, 22.5, -6.2, 17);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-4, 20.6);
    ctx.quadraticCurveTo(0, 18.6, 4, 20.6);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = hair;
    ctx.stroke();
  }

  // Eyes and mouth.
  ctx.fillStyle = '#2a1d14';
  ctx.beginPath();
  ctx.arc(-2.4, 16, 0.8, 0, Math.PI * 2);
  ctx.arc(2.4, 16, 0.8, 0, Math.PI * 2);
  ctx.fill();
  if (rank !== 13) {
    ctx.strokeStyle = '#a9493f';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-1.6, 20.5);
    ctx.quadraticCurveTo(0, 21.6, 1.6, 20.5);
    ctx.stroke();
  }

  ctx.fillStyle = GOLD;
  ctx.strokeStyle = '#8a6214';
  ctx.lineWidth = 0.7;
  if (rank === 13) {
    // A five-pointed crown set with jewels.
    ctx.beginPath();
    ctx.moveTo(-7.5, 11);
    ctx.lineTo(-8.5, 2);
    ctx.lineTo(-4.5, 6);
    ctx.lineTo(-2.2, 0.5);
    ctx.lineTo(0, 5);
    ctx.lineTo(2.2, 0.5);
    ctx.lineTo(4.5, 6);
    ctx.lineTo(8.5, 2);
    ctx.lineTo(7.5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d2283a';
    ctx.beginPath();
    ctx.arc(0, 8.6, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f62c8';
    ctx.beginPath();
    ctx.arc(-4.5, 9, 1, 0, Math.PI * 2);
    ctx.arc(4.5, 9, 1, 0, Math.PI * 2);
    ctx.fill();
  } else if (rank === 12) {
    // A tiara of arches topped with pearls.
    ctx.beginPath();
    ctx.moveTo(-7, 10.5);
    ctx.quadraticCurveTo(-6, 4, -3.5, 6.5);
    ctx.quadraticCurveTo(0, 0.5, 3.5, 6.5);
    ctx.quadraticCurveTo(6, 4, 7, 10.5);
    ctx.quadraticCurveTo(0, 8.5, -7, 10.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffaf0';
    for (const [px, py] of [
      [0, 2.6],
      [-4.6, 5.2],
      [4.6, 5.2],
    ] as const) {
      ctx.beginPath();
      ctx.arc(px, py, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // A rose held at the shoulder.
    ctx.fillStyle = '#d23a4a';
    ctx.beginPath();
    ctx.arc(13, 33, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8f1c29';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.arc(13, 33, 1.6, 0, Math.PI * 1.5);
    ctx.stroke();
  } else {
    // A soft cap with a sweeping feather.
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(-8, 11);
    ctx.quadraticCurveTo(-7, 3, 1, 3.5);
    ctx.quadraticCurveTo(8, 4, 8.5, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(-8, 9.5, 16.5, 2);
    ctx.strokeStyle = '#e8b33a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(5, 5);
    ctx.quadraticCurveTo(14, -1, 19, 8);
    ctx.stroke();
    ctx.strokeStyle = '#a07415';
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const t = 7 + i * 2.4;
      ctx.moveTo(t, 2 + (i - 2) ** 2 * 0.35);
      ctx.lineTo(t + 1.5, 5 + (i - 2) ** 2 * 0.35);
    }
    ctx.stroke();
  }
}

/** The back: a deep blue lattice with a gilt cloud in an oval cartouche. */
export function paintBack(ctx: CanvasRenderingContext2D): void {
  roundRect(ctx, 0.5, 0.5, CARD_W - 1, CARD_H - 1, RADIUS);
  ctx.fillStyle = '#fbfaf6';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgb(0 0 0 / 0.3)';
  ctx.stroke();

  const inset = 5;
  const w = CARD_W - inset * 2;
  const h = CARD_H - inset * 2;
  ctx.save();
  roundRect(ctx, inset, inset, w, h, 4);
  const blue = ctx.createLinearGradient(0, inset, 0, inset + h);
  blue.addColorStop(0, '#26479b');
  blue.addColorStop(1, '#172f6e');
  ctx.fillStyle = blue;
  ctx.fill();
  ctx.clip();

  // A lattice of fine diagonals.
  ctx.strokeStyle = 'rgb(160 190 255 / 0.28)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let d = -h; d < w + h; d += 7) {
    ctx.moveTo(inset + d, inset);
    ctx.lineTo(inset + d + h, inset + h);
    ctx.moveTo(inset + d, inset + h);
    ctx.lineTo(inset + d + h, inset);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgb(200 215 255 / 0.3)';
  for (let yy = inset + 3.5; yy < inset + h; yy += 7) {
    for (let xx = inset + 3.5; xx < inset + w; xx += 7) {
      ctx.fillRect(xx - 0.6, yy - 0.6, 1.2, 1.2);
    }
  }
  ctx.restore();

  roundRect(ctx, inset + 2.5, inset + 2.5, w - 5, h - 5, 3);
  ctx.strokeStyle = 'rgb(222 186 96 / 0.85)';
  ctx.lineWidth = 0.9;
  ctx.stroke();

  // The cartouche and its cloud.
  const cx = CARD_W / 2;
  const cy = CARD_H / 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 20, 24, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#1a3478';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#deba60';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 17, 21, 0, 0, Math.PI * 2);
  ctx.lineWidth = 0.6;
  ctx.stroke();

  ctx.fillStyle = '#e6c56f';
  ctx.beginPath();
  ctx.arc(cx - 6.5, cy + 2, 5, 0, Math.PI * 2);
  ctx.arc(cx + 1, cy - 2.5, 7, 0, Math.PI * 2);
  ctx.arc(cx + 8, cy + 2.5, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - 6.5, cy + 2, 14.5, 5);
  ctx.beginPath();
  ctx.arc(cx - 6.5, cy + 2, 5, Math.PI / 2, Math.PI);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
  ctx.beginPath();
  ctx.arc(cx - 1, cy - 5, 2.4, 0, Math.PI * 2);
  ctx.fill();
  for (const [sx, sy] of [
    [cx, cy - 16],
    [cx, cy + 16],
    [cx - 12, cy - 10],
    [cx + 12, cy + 12],
  ] as const) {
    ctx.fillStyle = '#e6c56f';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 2.2);
    ctx.lineTo(sx + 0.7, sy - 0.7);
    ctx.lineTo(sx + 2.2, sy);
    ctx.lineTo(sx + 0.7, sy + 0.7);
    ctx.lineTo(sx, sy + 2.2);
    ctx.lineTo(sx - 0.7, sy + 0.7);
    ctx.lineTo(sx - 2.2, sy);
    ctx.lineTo(sx - 0.7, sy - 0.7);
    ctx.fill();
  }
}

/** Shadow sprites extend this far past the card on every side. */
const SHADOW_PAD = 16;

function paintShadow(
  ctx: CanvasRenderingContext2D,
  scale: number,
  blur: number,
  alpha: number,
): void {
  // Only the shadow lands on the sprite: the card itself is drawn far away.
  // Shadow blur and offset are in canvas pixels, not units.
  const away = 1000;
  ctx.shadowColor = `rgb(0 0 0 / ${alpha})`;
  ctx.shadowBlur = blur * scale;
  ctx.shadowOffsetX = away * scale;
  ctx.fillStyle = '#000';
  roundRect(ctx, SHADOW_PAD - away, SHADOW_PAD, CARD_W, CARD_H, RADIUS);
  ctx.fill();
}

type Paint = (ctx: CanvasRenderingContext2D) => void;

/**
 * Every card face, the back and two shadows (resting and lifted), each
 * painted on first use at the scale the table is drawn at, and again
 * when that scale changes.
 */
export class CardArt {
  private scale = 0;
  private faces: (HTMLCanvasElement | undefined)[] = [];
  private back: HTMLCanvasElement | undefined;
  private shadows: (HTMLCanvasElement | undefined)[] = [];

  /** Picks up the scale of `ctx`; call once per frame before drawing. */
  prepare(ctx: CanvasRenderingContext2D): void {
    const transform = ctx.getTransform();
    const scale = Math.hypot(transform.a, transform.b);
    if (Math.abs(scale - this.scale) <= 0.001) return;
    this.scale = scale;
    this.faces = [];
    this.back = undefined;
    this.shadows = [];
  }

  private sprite(width: number, height: number, paint: Paint): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(width * this.scale));
    canvas.height = Math.max(1, Math.ceil(height * this.scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      paint(ctx);
    }
    return canvas;
  }

  image(card: number, faceUp: boolean): HTMLCanvasElement {
    if (!faceUp) {
      this.back ??= this.sprite(CARD_W, CARD_H, paintBack);
      return this.back;
    }
    let face = this.faces[card];
    if (!face) {
      face = this.sprite(CARD_W, CARD_H, (ctx) => paintFace(ctx, card));
      this.faces[card] = face;
    }
    return face;
  }

  /**
   * Draws a card at (x, y); `squash` (0–1) narrows it about its middle,
   * for turning it over.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    card: number,
    faceUp: boolean,
    x: number,
    y: number,
    squash = 1,
  ): void {
    const width = CARD_W * squash;
    ctx.drawImage(this.image(card, faceUp), x + (CARD_W - width) / 2, y, width, CARD_H);
  }

  /** The card's shadow at (x, y): resting (0) or lifted off the table (1). */
  shadow(ctx: CanvasRenderingContext2D, x: number, y: number, lifted: 0 | 1, squash = 1): void {
    let image = this.shadows[lifted];
    if (!image) {
      image = this.sprite(CARD_W + SHADOW_PAD * 2, CARD_H + SHADOW_PAD * 2, (layer) =>
        paintShadow(layer, this.scale, lifted ? 12 : 2.5, lifted ? 0.42 : 0.3),
      );
      this.shadows[lifted] = image;
    }
    const dy = lifted ? 7 : 1.2;
    const width = (CARD_W + SHADOW_PAD * 2) * squash;
    ctx.drawImage(
      image,
      x + CARD_W / 2 - width / 2 + (lifted ? 2 : 0),
      y - SHADOW_PAD + dy,
      width,
      CARD_H + SHADOW_PAD * 2,
    );
  }
}
