import { MeshStandardMaterial } from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

type Rgb = [number, number, number];

interface FabricOptions {
  color: Rgb;
  seed: number;
  /** Tiles across the surface; one tile is roughly half a metre of cloth. */
  repeat: [number, number];
  /** Stripes woven across the cloth (a throw, a rug edge). */
  stripes?: { color: Rgb; every: number; width: number };
  /** How deep the creases read. */
  creases?: number;
}

const SIZE = 256;

/**
 * Soft cloth: a faint weave, blotchy tone where it has been sat on, and a
 * normal map of loose creases so bedding doesn't read as plastic.
 */
export function fabric(options: FabricOptions): MeshStandardMaterial {
  const { color, seed, repeat, stripes, creases = 6 } = options;
  const folds = fbm(SIZE, { cellsX: 3, cellsY: 5, octaves: 4, gain: 0.55, seed });
  const rng = createRng(seed + 7);
  const { canvas, ctx } = createCanvas(SIZE);
  const image = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const weave = (x + y) % 2 === 0 ? 0.04 : -0.04;
      let base = color;
      if (stripes && y % stripes.every < stripes.width) base = stripes.color;
      const tone = 0.86 + (folds[i] ?? 0) * 0.22 + weave + (rng() - 0.5) * 0.05;
      image.data[i * 4] = Math.min(255, base[0] * tone);
      image.data[i * 4 + 1] = Math.min(255, base[1] * tone);
      image.data[i * 4 + 2] = Math.min(255, base[2] * tone);
      image.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  return new MeshStandardMaterial({
    map: canvasTexture(canvas, { repeat }),
    normalMap: normalTexture(folds, SIZE, creases, { repeat }),
    roughness: 0.95,
    envMapIntensity: 0.4,
  });
}
