/**
 * The blocks, painted once per colour and size (glossy and bevelled) and
 * copied into place each frame.
 */
import { Layer } from '../engine';
import { KINDS, PALETTES, type Kind, type Palette } from './pieces';

/** How a block is shown: falling, settled (a little dimmer), as the ghost, or dead. */
export type Variant = 'solid' | 'settled' | 'ghost' | 'grey';

const GREY: Palette = { face: '#5d6474', light: '#9aa1b1', dark: '#2c313c' };

function paintBlock(ctx: CanvasRenderingContext2D, s: number, color: Palette, variant: Variant) {
  const r = s * 0.14;
  const inset = 0.5;
  ctx.beginPath();
  ctx.roundRect(inset, inset, s - inset * 2, s - inset * 2, r);

  if (variant === 'ghost') {
    ctx.fillStyle = color.face;
    ctx.globalAlpha = 0.14;
    ctx.fill();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = color.light;
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath();
    ctx.roundRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84, r * 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }

  ctx.save();
  ctx.clip();

  // The body: lit from the top left.
  const body = ctx.createLinearGradient(0, 0, s, s);
  body.addColorStop(0, color.light);
  body.addColorStop(0.35, color.face);
  body.addColorStop(1, color.dark);
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, s, s);

  // Bevels: light on the top and left, shade on the bottom and right.
  const b = s * 0.15;
  const bevel = (points: number[], style: string) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(points[0] ?? 0, points[1] ?? 0);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i] ?? 0, points[i + 1] ?? 0);
    ctx.closePath();
    ctx.fill();
  };
  bevel([0, 0, s, 0, s - b, b, b, b], 'rgb(255 255 255 / 0.42)');
  bevel([0, 0, b, b, b, s - b, 0, s], 'rgb(255 255 255 / 0.2)');
  bevel([0, s, b, s - b, s - b, s - b, s, s], 'rgb(0 0 0 / 0.38)');
  bevel([s, 0, s, s, s - b, s - b, s - b, b], 'rgb(0 0 0 / 0.24)');

  // The face, gently domed.
  const face = ctx.createLinearGradient(0, b, 0, s - b);
  face.addColorStop(0, color.face);
  face.addColorStop(1, mix(color.face, color.dark, 0.35));
  ctx.fillStyle = face;
  ctx.fillRect(b, b, s - b * 2, s - b * 2);

  // Gloss across the upper half and a glint in the corner.
  const gloss = ctx.createLinearGradient(0, b, 0, s * 0.55);
  gloss.addColorStop(0, 'rgb(255 255 255 / 0.42)');
  gloss.addColorStop(1, 'rgb(255 255 255 / 0.04)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.roundRect(b, b, s - b * 2, (s - b * 2) * 0.45, [r * 0.6, r * 0.6, s * 0.3, s * 0.3]);
  ctx.fill();
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.beginPath();
  ctx.ellipse(b + s * 0.1, b + s * 0.08, s * 0.07, s * 0.04, -0.6, 0, Math.PI * 2);
  ctx.fill();

  if (variant === 'settled') {
    ctx.fillStyle = 'rgb(8 10 24 / 0.2)';
    ctx.fillRect(0, 0, s, s);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgb(0 0 0 / 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(inset, inset, s - inset * 2, s - inset * 2, r);
  ctx.stroke();
}

/** Mixes two #rrggbb colours. */
function mix(a: string, b: string, t: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  const parts = [0, 1, 2].map((i) =>
    Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t),
  );
  return `rgb(${parts.join(' ')})`;
}

/** Every block picture at one size, painted when first drawn. */
export class Sprites {
  private readonly layers = new Map<Kind, Record<Variant, Layer>>();

  constructor(readonly size: number) {
    const grey = new Layer(size, size, (ctx) => paintBlock(ctx, size, GREY, 'grey'));
    for (const kind of KINDS) {
      const palette = PALETTES[kind];
      const make = (variant: Variant) =>
        new Layer(size, size, (ctx) => paintBlock(ctx, size, palette, variant));
      this.layers.set(kind, {
        solid: make('solid'),
        settled: make('settled'),
        ghost: make('ghost'),
        grey,
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D, kind: Kind, variant: Variant, x: number, y: number): void {
    this.layers.get(kind)?.[variant].draw(ctx, x, y);
  }
}
