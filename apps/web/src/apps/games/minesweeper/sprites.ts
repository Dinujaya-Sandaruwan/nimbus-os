/**
 * The tiles and glyphs of the minefield, painted once into an atlas at the
 * canvas's resolution and copied from there each frame. Unlike a Layer the
 * atlas does not follow the drawing transform, so sprites can be drawn
 * scaled (popping tiles, dropping flags) without being repainted.
 */

/** Size of a cell in game units. */
export const CELL = 32;

export const NUMBER_COLORS = [
  '',
  '#1e4fd8',
  '#1f7a1f',
  '#d32020',
  '#14237a',
  '#7a1414',
  '#0f7b7b',
  '#1b1b1b',
  '#6b6b6b',
] as const;

export const SPRITES = [
  'tile',
  'tileHover',
  'open',
  'n1',
  'n2',
  'n3',
  'n4',
  'n5',
  'n6',
  'n7',
  'n8',
  'hit',
  'flag',
  'question',
  'mine',
  'cross',
] as const;

export type SpriteName = (typeof SPRITES)[number];

/** Pixels of empty space around each sprite in the atlas, so they don't bleed. */
const GUTTER = 2;

export class SpriteAtlas {
  private canvas: HTMLCanvasElement | null = null;
  private scale = 0;
  private slot = 0;

  /** Makes sure the sprites are painted for `scale` canvas pixels per unit. */
  prepare(scale: number): void {
    if (this.canvas && Math.abs(scale - this.scale) < 0.001) return;
    this.scale = scale;
    this.slot = Math.ceil(CELL * scale) + GUTTER * 2;
    this.canvas ??= document.createElement('canvas');
    this.canvas.width = this.slot * SPRITES.length;
    this.canvas.height = this.slot;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    SPRITES.forEach((name, i) => {
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, i * this.slot + GUTTER, GUTTER);
      ctx.beginPath();
      ctx.rect(0, 0, CELL, CELL);
      ctx.clip();
      paintSprite(ctx, name);
      ctx.restore();
    });
  }

  /** Draws a sprite with its top left at (x, y), `size` units square. */
  draw(ctx: CanvasRenderingContext2D, name: SpriteName, x: number, y: number, size = CELL): void {
    if (!this.canvas) return;
    const index = SPRITES.indexOf(name);
    const inner = this.slot - GUTTER * 2;
    ctx.drawImage(this.canvas, index * this.slot + GUTTER, GUTTER, inner, inner, x, y, size, size);
  }

  /** Draws a sprite scaled about the cell's centre. */
  drawScaled(
    ctx: CanvasRenderingContext2D,
    name: SpriteName,
    x: number,
    y: number,
    scale: number,
    lift = 0,
  ): void {
    const size = CELL * scale;
    const offset = (CELL - size) / 2;
    this.draw(ctx, name, x + offset, y + offset - lift, size);
  }
}

function paintSprite(ctx: CanvasRenderingContext2D, name: SpriteName): void {
  switch (name) {
    case 'tile':
      paintTile(ctx, false);
      break;
    case 'tileHover':
      paintTile(ctx, true);
      break;
    case 'open':
      paintOpen(ctx);
      break;
    case 'hit':
      paintOpen(ctx, ['#ff7a66', '#d92b1f']);
      break;
    case 'flag':
      paintFlag(ctx);
      break;
    case 'question':
      paintGlyph(ctx, '?', '#2c3e66');
      break;
    case 'mine':
      paintMine(ctx);
      break;
    case 'cross':
      paintCross(ctx);
      break;
    default: {
      const n = Number(name.slice(1));
      paintOpen(ctx);
      paintGlyph(ctx, String(n), NUMBER_COLORS[n] ?? '#000');
    }
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A raised, bevelled tile with soft light from the top left. */
function paintTile(ctx: CanvasRenderingContext2D, hover: boolean): void {
  const inset = 1.2;
  const size = CELL - inset * 2;
  // Contact shadow under the tile.
  ctx.fillStyle = 'rgb(20 30 45 / 0.35)';
  roundRect(ctx, inset + 0.4, inset + 1.2, size, size, 5);
  ctx.fill();

  const body = ctx.createLinearGradient(0, inset, CELL, CELL - inset);
  body.addColorStop(0, hover ? '#f1f6fc' : '#e3eaf3');
  body.addColorStop(0.55, hover ? '#d2dcea' : '#c3cfdf');
  body.addColorStop(1, hover ? '#aebdd1' : '#9fb0c6');
  ctx.fillStyle = body;
  roundRect(ctx, inset, inset, size, size, 5);
  ctx.fill();

  // Bevel: a lit top-left rim and a shaded bottom-right one.
  ctx.save();
  roundRect(ctx, inset, inset, size, size, 5);
  ctx.clip();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.85)';
  ctx.beginPath();
  ctx.moveTo(inset + 1, CELL - inset - 3);
  ctx.lineTo(inset + 1, inset + 1);
  ctx.lineTo(CELL - inset - 3, inset + 1);
  ctx.stroke();
  ctx.strokeStyle = 'rgb(60 78 104 / 0.55)';
  ctx.beginPath();
  ctx.moveTo(inset + 3, CELL - inset - 1);
  ctx.lineTo(CELL - inset - 1, CELL - inset - 1);
  ctx.lineTo(CELL - inset - 1, inset + 3);
  ctx.stroke();
  // A soft sheen across the top half.
  const sheen = ctx.createLinearGradient(0, inset, 0, CELL / 2);
  sheen.addColorStop(0, 'rgb(255 255 255 / 0.35)');
  sheen.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(inset, inset, size, CELL / 2 - inset);
  ctx.restore();

  ctx.lineWidth = 0.8;
  ctx.strokeStyle = 'rgb(40 55 80 / 0.45)';
  roundRect(ctx, inset + 0.4, inset + 0.4, size - 0.8, size - 0.8, 4.6);
  ctx.stroke();
}

/** An opened cell: a flat face sunk into the board. */
function paintOpen(ctx: CanvasRenderingContext2D, colors = ['#eef2f6', '#dde3ea']): void {
  const face = ctx.createLinearGradient(0, 0, 0, CELL);
  face.addColorStop(0, colors[0] ?? '#eef2f6');
  face.addColorStop(1, colors[1] ?? '#dde3ea');
  ctx.fillStyle = face;
  ctx.fillRect(0, 0, CELL, CELL);
  // Inner shadow along the top and left edges.
  const top = ctx.createLinearGradient(0, 0, 0, 4);
  top.addColorStop(0, 'rgb(30 45 65 / 0.22)');
  top.addColorStop(1, 'rgb(30 45 65 / 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, CELL, 4);
  const left = ctx.createLinearGradient(0, 0, 4, 0);
  left.addColorStop(0, 'rgb(30 45 65 / 0.16)');
  left.addColorStop(1, 'rgb(30 45 65 / 0)');
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, 4, CELL);
  // Hairline grid.
  ctx.fillStyle = 'rgb(90 108 132 / 0.35)';
  ctx.fillRect(CELL - 0.8, 0, 0.8, CELL);
  ctx.fillRect(0, CELL - 0.8, CELL, 0.8);
}

function paintGlyph(ctx: CanvasRenderingContext2D, text: string, color: string): void {
  ctx.font = `900 ${CELL * 0.62}px "SF Pro Rounded", system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const y = CELL / 2 + 1.5;
  // An embossed edge: light below, colour on top.
  ctx.fillStyle = 'rgb(255 255 255 / 0.8)';
  ctx.fillText(text, CELL / 2, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, CELL / 2, y);
}

/** A cast-iron sea mine: a glossy sphere with spikes. */
function paintMine(ctx: CanvasRenderingContext2D): void {
  const c = CELL / 2;
  const r = CELL * 0.24;
  ctx.save();
  ctx.translate(c, c);
  // Soft drop shadow.
  ctx.fillStyle = 'rgb(0 0 0 / 0.25)';
  ctx.beginPath();
  ctx.ellipse(1.5, r + 3, r * 0.9, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const long = i % 2 === 0 ? r + 5.5 : r + 4;
    ctx.strokeStyle = '#1b1d22';
    ctx.lineWidth = i % 2 === 0 ? 2.4 : 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6);
    ctx.lineTo(Math.cos(a) * long, Math.sin(a) * long);
    ctx.stroke();
    ctx.fillStyle = '#3a3f48';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * long, Math.sin(a) * long, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const body = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  body.addColorStop(0, '#6a717d');
  body.addColorStop(0.35, '#2a2e36');
  body.addColorStop(1, '#07080a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  // Specular highlight and a rim of reflected light.
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.22, r * 0.15, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgb(160 180 210 / 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.8, 0.2, Math.PI * 0.9);
  ctx.stroke();
  ctx.restore();
}

/** A red pennant on a steel pole with a little base. */
function paintFlag(ctx: CanvasRenderingContext2D): void {
  const pole = CELL * 0.56;
  const top = CELL * 0.2;
  const foot = CELL * 0.76;
  // Base plinth.
  const base = ctx.createLinearGradient(0, foot - 2, 0, foot + 4);
  base.addColorStop(0, '#5a6270');
  base.addColorStop(1, '#23272e');
  ctx.fillStyle = base;
  roundRect(ctx, CELL * 0.3, foot, CELL * 0.4, 3.4, 1.4);
  ctx.fill();
  roundRect(ctx, CELL * 0.38, foot - 2.4, CELL * 0.24, 2.8, 1);
  ctx.fill();
  // Pole.
  const steel = ctx.createLinearGradient(pole - 1.2, 0, pole + 1.2, 0);
  steel.addColorStop(0, '#9aa3b0');
  steel.addColorStop(0.5, '#e8ecf1');
  steel.addColorStop(1, '#58606c');
  ctx.fillStyle = steel;
  ctx.fillRect(pole - 1.1, top, 2.2, foot - top);
  // The cloth, with a gentle wave.
  const cloth = ctx.createLinearGradient(CELL * 0.18, top, pole, top + CELL * 0.3);
  cloth.addColorStop(0, '#ff5a45');
  cloth.addColorStop(0.6, '#e5271b');
  cloth.addColorStop(1, '#a8150d');
  ctx.fillStyle = cloth;
  ctx.beginPath();
  ctx.moveTo(pole - 0.6, top);
  ctx.quadraticCurveTo(CELL * 0.4, top + 1.5, CELL * 0.2, top + CELL * 0.17);
  ctx.quadraticCurveTo(CELL * 0.38, top + CELL * 0.22, pole - 0.6, top + CELL * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.4)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(pole - 2, top + 1.6);
  ctx.quadraticCurveTo(CELL * 0.42, top + 2.8, CELL * 0.27, top + CELL * 0.15);
  ctx.stroke();
  ctx.fillStyle = '#f2f4f7';
  ctx.beginPath();
  ctx.arc(pole, top - 0.4, 1.7, 0, Math.PI * 2);
  ctx.fill();
}

/** A red cross over a wrongly flagged cell. */
function paintCross(ctx: CanvasRenderingContext2D): void {
  const a = CELL * 0.2;
  const b = CELL * 0.8;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(120 0 0 / 0.5)';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(a, a + 1);
  ctx.lineTo(b, b + 1);
  ctx.moveTo(b, a + 1);
  ctx.lineTo(a, b + 1);
  ctx.stroke();
  ctx.strokeStyle = '#ef2b1d';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(a, a);
  ctx.lineTo(b, b);
  ctx.moveTo(b, a);
  ctx.lineTo(a, b);
  ctx.stroke();
}
