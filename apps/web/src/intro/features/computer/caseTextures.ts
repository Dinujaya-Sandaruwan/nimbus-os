import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/**
 * Hex-punched steel for the front panel, as an alpha map: white is metal,
 * black the holes. One tile holds a centre hole and four quarter holes, so
 * it repeats seamlessly. Mipmapping averages it to a dark veil at a distance,
 * which takes a tile that halves evenly at every level: a 56-pixel side rounds
 * off on the way down, and the error shows as bands across the mesh. The tile is
 * stretched to the panel's hex pitch, so the holes are drawn squashed to come out round.
 */
export function perforationAlpha(repeat: [number, number]): Texture {
  const width = 32;
  const height = 64;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000';
  const holes: [number, number][] = [
    [width / 2, height / 2],
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ];
  for (const [x, y] of holes) {
    ctx.beginPath();
    ctx.ellipse(x, y, 11.2, (11.2 * height) / 56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = canvasTexture(canvas, { color: false, repeat });
  // Anisotropy keeps the sharper level along one axis, which brings the bands back.
  texture.anisotropy = 1;
  return texture;
}

/** Square-woven nylon mesh of a magnetic dust filter, as an alpha map: fine and dense, so what is under it shows only dimly. */
export function filterAlpha(repeat: [number, number]): Texture {
  const size = 16;
  const { canvas, ctx } = createCanvas(size, size);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, 11);
  ctx.fillRect(0, 0, 11, size);
  return canvasTexture(canvas, { color: false, repeat });
}

/**
 * Braided nylon sleeving: two families of flat strands crossing at 45
 * degrees, over two and under two. u runs along the cable, v around it.
 */
export function braidTexture(): Texture {
  const size = 64;
  const { canvas, ctx } = createCanvas(size, size);
  const image = ctx.createImageData(size, size);
  const strands = 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const a = (u + v) * strands;
      const b = (u - v + 1) * strands;
      const over = (Math.floor(a) + Math.floor(b * 0.5)) % 2 === 0;
      const across = over ? a - Math.floor(a) : b - Math.floor(b);
      // Each strand is a bundle of fibres: rounded across, with fine lines.
      const round = Math.sin(across * Math.PI);
      const fibre = 0.85 + 0.15 * Math.sin(across * Math.PI * 9);
      const shade = 12 + 46 * round * fibre * (over ? 1 : 0.8);
      const index = (y * size + x) * 4;
      image.data[index] = shade;
      image.data[index + 1] = shade;
      image.data[index + 2] = shade * 1.06;
      image.data[index + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvasTexture(canvas, { repeat: [1, 1] });
}

/** Edges of thin aluminium fins, seen side-on: bright lines on shadow. u runs across the fins. */
export function finTexture(): Texture {
  const width = 16;
  const height = 4;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#121418';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#7d838d';
  ctx.fillRect(0, 0, 3, height);
  ctx.fillStyle = '#3d4249';
  ctx.fillRect(3, 0, 2, height);
  return canvasTexture(canvas, { repeat: [1, 1] });
}

/** A window cut in the shroud's side, as fractions of its length (back to front) and height. */
export interface ShroudWindow {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/**
 * The shroud's glass-side face: powder coat, vent slots toward the front and a
 * window over the power supply. The window is left transparent, so the face is
 * drawn with an alpha test and the supply shows through it.
 */
export function shroudSideTexture(window: ShroudWindow): Texture {
  const width = 1024;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(31);
  ctx.fillStyle = '#1b1c20';
  ctx.fillRect(0, 0, width, height);
  // Powder-coat orange peel.
  for (let i = 0; i < 9000; i++) {
    const shade = 22 + rng() * 10;
    ctx.fillStyle = `rgba(${shade}, ${shade}, ${shade + 3}, 0.35)`;
    ctx.fillRect(rng() * width, rng() * height, 1.5, 1.5);
  }
  // The window: a soft shadow above its rolled lip, a catch-light below, then cut out.
  const wx = window.u0 * width;
  const wy = (1 - window.v1) * height;
  const ww = (window.u1 - window.u0) * width;
  const wh = (window.v1 - window.v0) * height;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(wx - 3, wy - 3, ww + 6, wh + 6, 14);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 125, 135, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(wx - 1, wy + 1, ww + 2, wh + 2, 12);
  ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, 11);
  ctx.fill();
  ctx.restore();
  // Vent slots toward the front, where the bottom fan blows in.
  for (let i = 0; i < 22; i++) {
    const x = 640 + i * 16;
    ctx.fillStyle = '#050506';
    ctx.beginPath();
    ctx.roundRect(x, 56, 7, 144, 3.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(140, 145, 155, 0.18)';
    ctx.fillRect(x + 1, 199, 5, 1.5);
  }
  return canvasTexture(canvas);
}

/**
 * The spec label on the power supply's side, seen through the shroud window:
 * printed in grey on black, the way premium supplies are, so it reads as a
 * part rather than a sign.
 */
export function psuLabelTexture(): Texture {
  const width = 512;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#111215';
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#9a9ea6';
  ctx.font = '600 44px "Inter Variable", sans-serif';
  ctx.fillText('N I M B U S', 36, 92);
  ctx.fillStyle = '#80848c';
  ctx.font = '500 24px "Inter Variable", sans-serif';
  ctx.fillText('PLATINUM  850 W', 38, 136);
  ctx.fillRect(38, 158, 436, 1.5);
  ctx.fillStyle = '#62666d';
  ctx.font = '400 13px "Inter Variable", sans-serif';
  ctx.fillText('FULLY MODULAR  |  ATX 3.1  |  12V-2x6', 38, 186);
  ctx.fillText('AC INPUT 100-240V ~ 10A 50/60Hz', 38, 208);
  return canvasTexture(canvas);
}

/** Fine random grain for a roughness map, so painted steel is not a perfect mirror. */
export function grainTexture(seed = 5): Texture {
  const size = 128;
  const { canvas, ctx } = createCanvas(size, size);
  const rng = createRng(seed);
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const value = 150 + rng() * 70;
    image.data[i * 4] = value;
    image.data[i * 4 + 1] = value;
    image.data[i * 4 + 2] = value;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvasTexture(canvas, { color: false, repeat: [1, 1] });
}
