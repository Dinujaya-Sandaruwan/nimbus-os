import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { HAND_FONT } from '@/intro/shared/textures/stickyNote';
import { createRng } from '@/intro/shared/textures/noise';

export interface BookSpec {
  title: string;
  color: string;
  ink: string;
  width: number;
  height: number;
  depth: number;
}

/** Book spine: title running bottom-to-top, a band or two, a publisher mark. */
export function spineTexture(book: BookSpec, seed: number): Texture {
  const width = 64;
  const height = 384;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(seed);
  ctx.fillStyle = book.color;
  ctx.fillRect(0, 0, width, height);

  const wear = ctx.createLinearGradient(0, 0, width, 0);
  wear.addColorStop(0, 'rgba(0,0,0,0.35)');
  wear.addColorStop(0.2, 'rgba(255,255,255,0.06)');
  wear.addColorStop(0.8, 'rgba(0,0,0,0)');
  wear.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = book.ink;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, 26, width, 6);
  if (rng() > 0.4) ctx.fillRect(0, height - 60, width, 4);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(width / 2 + 2, height - 80);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `700 ${book.title.length > 14 ? 26 : 30}px "Inter Variable", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(book.title, 0, 0, height - 120);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(width / 2, height - 32, 9, 0, Math.PI * 2);
  ctx.fill();
  return canvasTexture(canvas);
}

/** Energy drink can wrap (a made-up brand). */
export function canTexture(base: string, accent: string, name: string): Texture {
  const width = 512;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 150);
  for (let x = 0; x <= width; x += 16) ctx.lineTo(x, 150 + Math.sin(x / 30) * 18);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();
  ctx.font = '800 64px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  for (const x of [width * 0.25, width * 0.75]) ctx.fillText(name, x, 118);
  ctx.font = '600 20px "Inter Variable", sans-serif';
  ctx.fillText('ZERO SUGAR · 500ML', width * 0.25, 200);
  return canvasTexture(canvas);
}

/** Mug print. */
export function mugTexture(): Texture {
  const width = 512;
  const height = 192;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#1d2230';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '500 34px "JetBrains Mono Variable", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('while(awake)', width * 0.3, 90);
  ctx.fillText('  coffee++;', width * 0.3, 132);
  return canvasTexture(canvas);
}

/** Crumpled print-out with code on it. */
export function printoutTexture(): Texture {
  const width = 256;
  const height = 340;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(8);
  ctx.fillStyle = '#e9e6dd';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(40,40,50,0.75)';
  for (let y = 24; y < height - 20; y += 9) {
    const indent = Math.floor(rng() * 4) * 12;
    ctx.fillRect(18 + indent, y, 40 + rng() * 150, 3);
  }
  ctx.strokeStyle = 'rgba(200, 30, 40, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(120, 150, 70, 18, -0.05, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(200, 30, 40, 0.9)';
  ctx.font = `700 30px ${HAND_FONT}`;
  ctx.fillText('why??', 170, 205);
  return canvasTexture(canvas);
}

/** Rubik's cube face: 3x3 stickers on black plastic. */
export function cubeFaceTexture(colors: string[]): Texture {
  const size = 128;
  const { canvas, ctx } = createCanvas(size);
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, size, size);
  const cell = size / 3;
  colors.forEach((color, index) => {
    const x = (index % 3) * cell;
    const y = Math.floor(index / 3) * cell;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, cell - 10, cell - 10, 6);
    ctx.fill();
  });
  return canvasTexture(canvas);
}
