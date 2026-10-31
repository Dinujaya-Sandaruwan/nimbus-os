import { type Texture } from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

const RUG_SIZE = 512;

/**
 * Flat-woven rug: indigo field with a rust diamond lattice, a cream border
 * and a worn, uneven tone. Returns its colour and a pile normal map.
 */
export function rugTextures(): { map: Texture; normalMap: Texture } {
  const size = RUG_SIZE;
  const { canvas, ctx } = createCanvas(size);
  ctx.fillStyle = '#373c55';
  ctx.fillRect(0, 0, size, size);

  // Diamond lattice across the field.
  ctx.save();
  ctx.beginPath();
  ctx.rect(size * 0.13, size * 0.13, size * 0.74, size * 0.74);
  ctx.clip();
  ctx.strokeStyle = '#94503c';
  ctx.lineWidth = 5;
  const step = size / 8;
  for (let i = -8; i <= 16; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + size, size);
    ctx.moveTo(i * step, size);
    ctx.lineTo(i * step + size, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9b48f';
  for (let gx = 0; gx <= 8; gx++) {
    for (let gy = 0; gy <= 8; gy++) {
      const cx = gx * step + ((gy % 2) * step) / 2;
      const cy = gy * (step / 2) * 2;
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
    }
  }
  ctx.restore();

  // Border bands.
  const band = (inset: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    const at = size * inset;
    ctx.strokeRect(at, at, size - 2 * at, size - 2 * at);
  };
  band(0.06, size * 0.07, '#c9b48f');
  band(0.06, 4, '#94503c');
  band(0.115, 6, '#94503c');

  // Wear: uneven tone over everything.
  const wear = fbm(size, { cellsX: 6, octaves: 4, seed: 71 });
  const image = ctx.getImageData(0, 0, size, size);
  const rng = createRng(72);
  for (let i = 0; i < size * size; i++) {
    const tone = 0.8 + (wear[i] ?? 0) * 0.3 + (rng() - 0.5) * 0.08;
    image.data[i * 4] = Math.min(255, (image.data[i * 4] ?? 0) * tone);
    image.data[i * 4 + 1] = Math.min(255, (image.data[i * 4 + 1] ?? 0) * tone);
    image.data[i * 4 + 2] = Math.min(255, (image.data[i * 4 + 2] ?? 0) * tone);
  }
  ctx.putImageData(image, 0, 0);

  const pile = fbm(size, { cellsX: 64, octaves: 2, seed: 73 });
  return { map: canvasTexture(canvas), normalMap: normalTexture(pile, size, 2) };
}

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
