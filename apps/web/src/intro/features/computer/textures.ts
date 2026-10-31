import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

export { motherboardTexture } from './boardTexture';

/** Fine horizontal brushing over whatever is on the canvas. */
function brush(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const rng = createRng(seed);
  for (let y = 0; y < height; y++) {
    const a = 0.025 + rng() * 0.05;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255, 255, 255, ${a})` : `rgba(0, 0, 0, ${a})`;
    ctx.fillRect(0, y, width, 1);
  }
}

/**
 * The glass-side face of the graphics card's cover: a gunmetal plate with a
 * bevelled edge, the model name and fine lines. u runs back to front, v up.
 */
export function gpuSideTexture(): Texture {
  const width = 1024;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, '#5c616a');
  gradient.addColorStop(0.08, '#3b3f46');
  gradient.addColorStop(0.92, '#2c2f35');
  gradient.addColorStop(1, '#4b5058');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  brush(ctx, width, height, 9);
  // A recessed channel along the plate, with a chamfer catching light.
  ctx.fillStyle = '#1e2025';
  ctx.fillRect(0, 196, width, 22);
  ctx.fillStyle = 'rgba(160, 166, 176, 0.5)';
  ctx.fillRect(0, 218, width, 2);
  // Model name: printed light grey, not lit.
  ctx.fillStyle = '#c6cad1';
  ctx.font = '800 64px "Inter Variable", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  const name = 'H Y P E R I O N';
  ctx.fillText(name, width / 2, 96);
  const half = ctx.measureText(name).width / 2;
  ctx.fillStyle = '#8b919b';
  ctx.font = '600 26px "Inter Variable", sans-serif';
  ctx.fillText('X90  ·  24 GB', width / 2, 150);
  // Hairlines either side.
  ctx.fillStyle = 'rgba(190, 196, 205, 0.35)';
  ctx.fillRect(60, 95, width / 2 - half - 90, 2);
  ctx.fillRect(width / 2 + half + 30, 95, width / 2 - half - 90, 2);
  return canvasTexture(canvas);
}

/**
 * The card's backplate from above: anodised aluminium with brushing, a
 * flow-through cut-out at the front showing fins, screw holes and a debossed
 * name. u runs back to front (z), v runs from the glass edge to the slot.
 */
export function backplateTexture(): Texture {
  const width = 1024;
  const height = 432;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#26282d';
  ctx.fillRect(0, 0, width, height);
  brush(ctx, width, height, 31);
  // Flow-through window near the front, with fin edges seen through it.
  const wx = 770;
  ctx.fillStyle = '#0b0c0e';
  ctx.beginPath();
  ctx.roundRect(wx, 40, 220, 300, 18);
  ctx.fill();
  ctx.fillStyle = '#4a4f57';
  for (let x = wx + 6; x < wx + 214; x += 7) ctx.fillRect(x, 46, 2, 288);
  ctx.strokeStyle = '#5d626b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(wx, 40, 220, 300, 18);
  ctx.stroke();
  // Pressed rib along the length.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(30, 372, 720, 6);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(30, 378, 720, 2);
  // Screws round the GPU core and along the edges.
  const screw = (x: number, y: number) => {
    ctx.fillStyle = '#0d0e10';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7f848c';
    ctx.beginPath();
    ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2c30';
    ctx.fillRect(x - 4, y - 1, 8, 2);
    ctx.fillRect(x - 1, y - 4, 2, 8);
  };
  for (const [x, y] of [
    [300, 150],
    [420, 150],
    [300, 270],
    [420, 270],
    [40, 40],
    [40, 390],
    [700, 40],
    [700, 390],
  ] as const) {
    screw(x, y);
  }
  // Debossed name: a dark fill with a light lower edge.
  ctx.font = '800 44px "Inter Variable", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillText('H Y P E R I O N', 82, 82);
  ctx.fillStyle = '#17181b';
  ctx.fillText('H Y P E R I O N', 80, 80);
  ctx.font = '500 15px "JetBrains Mono Variable", monospace';
  ctx.fillStyle = 'rgba(170, 176, 186, 0.55)';
  ctx.fillText('X90 · 24GB GDDR7 · 384-BIT', 82, 118);
  return canvasTexture(canvas);
}

/** The pump's smoked-glass top: dark, with a fine engraved ring and mark. */
export function pumpCapTexture(): Texture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size, size);
  const c = size / 2;
  const gradient = ctx.createRadialGradient(c * 0.8, c * 0.7, 10, c, c, c);
  gradient.addColorStop(0, '#202329');
  gradient.addColorStop(1, '#0a0b0d');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(150, 156, 166, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.78, 0, Math.PI * 2);
  ctx.stroke();
  // A stylised cloud mark of three arcs.
  ctx.strokeStyle = 'rgba(205, 210, 218, 0.72)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(c - 22, c + 6, 20, Math.PI * 0.9, Math.PI * 1.75);
  ctx.arc(c + 6, c - 4, 28, Math.PI * 1.15, Math.PI * 1.95);
  ctx.arc(c + 30, c + 10, 16, Math.PI * 1.5, Math.PI * 0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(c - 40, c + 26);
  ctx.lineTo(c + 44, c + 26);
  ctx.stroke();
  return canvasTexture(canvas);
}

/** The round sticker on a fan's motor hub. */
export function fanStickerTexture(): Texture {
  const size = 128;
  const { canvas, ctx } = createCanvas(size, size);
  const c = size / 2;
  ctx.fillStyle = '#141518';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#3c4048';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(c, c, c - 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#b9bec6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 17px "Inter Variable", sans-serif';
  ctx.fillText('NIMBUS', c, c - 6);
  ctx.fillStyle = '#7d838c';
  ctx.font = '500 10px "JetBrains Mono Variable", monospace';
  ctx.fillText('DC12V 0.20A', c, c + 13);
  ctx.fillText('NF-120 PWM', c, c + 26);
  return canvasTexture(canvas);
}

/** The radiator's side channel: black steel with a small printed label. u runs along it. */
export function radiatorSideTexture(): Texture {
  const width = 512;
  const height = 48;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#16171a';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fillRect(0, 2, width, 1);
  ctx.fillRect(0, height - 3, width, 1);
  ctx.fillStyle = '#9aa0a8';
  ctx.font = '700 13px "Inter Variable", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('NIMBUS  FLOW 240', 190, 25);
  return canvasTexture(canvas);
}

/** Old name, kept until the tower moves to the new graphics card. */
export { gpuSideTexture as gpuTexture };
