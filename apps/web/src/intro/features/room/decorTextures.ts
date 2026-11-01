import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Screen print of mountains at dusk in a cream mount, for over the bed. */
export function printTexture(): Texture {
  const width = 640;
  const height = 460;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#e4dccb';
  ctx.fillRect(0, 0, width, height);

  const m = 46;
  const w = width - 2 * m;
  const h = height - 2 * m;
  ctx.save();
  ctx.beginPath();
  ctx.rect(m, m, w, h);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, m, 0, m + h);
  sky.addColorStop(0, '#4a5a8c');
  sky.addColorStop(0.55, '#d0807a');
  sky.addColorStop(1, '#f2b27a');
  ctx.fillStyle = sky;
  ctx.fillRect(m, m, w, h);
  ctx.fillStyle = '#f1c98a';
  ctx.beginPath();
  ctx.arc(m + w * 0.64, m + h * 0.52, h * 0.13, 0, Math.PI * 2);
  ctx.fill();

  const rng = createRng(19);
  const layers = ['#8a6a8c', '#655278', '#433a5e', '#2a2540'];
  layers.forEach((color, layer) => {
    const base = m + h * (0.5 + layer * 0.13);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(m, m + h);
    let x = m;
    ctx.lineTo(x, base);
    while (x < m + w) {
      x += 30 + rng() * 60;
      ctx.lineTo(x, base - rng() * h * (0.22 - layer * 0.03));
    }
    ctx.lineTo(m + w, m + h);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();
  return canvasTexture(canvas);
}
