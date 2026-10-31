import { Color, MeshPhysicalMaterial } from 'three';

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
  /** How blotchy the cloth's tone is, where it has been sat on and washed. */
  creases?: number;
  /** Soft velvety rim at grazing angles; brushed cotton is about 0.3. */
  sheen?: number;
  /** How deep the threads read in the light; a chunky linen is about 1.5. */
  weave?: number;
}

const SIZE = 256;
/** Threads across one weave tile, and weave tiles per colour tile. */
const THREADS = 64;
const WEAVE_TILES = 4;

/**
 * A tileable plain weave as a height field: warp and weft threads passing
 * over and under each other, each thread a little thicker or thinner than
 * its neighbours (slubs), as in cotton or linen.
 */
function weaveHeight(seed: number): Float32Array {
  const rng = createRng(seed);
  const warp = Array.from({ length: THREADS }, () => 0.75 + rng() * 0.5);
  const weft = Array.from({ length: THREADS }, () => 0.75 + rng() * 0.5);
  const slub = fbm(SIZE, { cellsX: 4, cellsY: 16, octaves: 2, seed: seed + 3 });
  const out = new Float32Array(SIZE * SIZE);
  const pitch = SIZE / THREADS;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cx = Math.floor(x / pitch);
      const cy = Math.floor(y / pitch);
      // Position across the thread, -1 at one edge to 1 at the other.
      const ux = ((x + 0.5) / pitch - cx) * 2 - 1;
      const uy = ((y + 0.5) / pitch - cy) * 2 - 1;
      const overWarp = (cx + cy) % 2 === 0;
      const warpRound = Math.sqrt(Math.max(0, 1 - ux * ux)) * (warp[cx] ?? 1);
      const weftRound = Math.sqrt(Math.max(0, 1 - uy * uy)) * (weft[cy] ?? 1);
      // The thread on top bulges where it crosses; the one beneath dips.
      const crossing = Math.cos((overWarp ? uy : ux) * Math.PI * 0.5);
      const h = overWarp ? warpRound * (0.6 + 0.4 * crossing) : weftRound * (0.6 + 0.4 * crossing);
      out[y * SIZE + x] = h * 0.8 + (slub[y * SIZE + x] ?? 0) * 0.2;
    }
  }
  return out;
}

/**
 * Soft cloth: a fine plain weave in the normal map (tiled much smaller than
 * the colour), a blotchy, washed tone with faint thread streaks in the
 * colour, fully matte with only a soft sheen at grazing angles, so bedding
 * reads as cotton rather than plastic. The folds themselves are geometry.
 */
export function fabric(options: FabricOptions): MeshPhysicalMaterial {
  const { color, seed, repeat, stripes, creases = 4, sheen = 0.3, weave = 1 } = options;
  const blotch = fbm(SIZE, { cellsX: 3, cellsY: 5, octaves: 4, gain: 0.55, seed });
  const streaks = fbm(SIZE, { cellsX: 2, cellsY: 64, octaves: 2, gain: 0.5, seed: seed + 11 });
  const rng = createRng(seed + 7);
  const contrast = 0.04 + creases * 0.025;
  const { canvas, ctx } = createCanvas(SIZE);
  const image = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      let base = color;
      if (stripes && y % stripes.every < stripes.width) base = stripes.color;
      const tone =
        0.94 +
        ((blotch[i] ?? 0.5) - 0.5) * contrast * 2 +
        ((streaks[i] ?? 0.5) - 0.5) * 0.05 +
        (rng() - 0.5) * 0.03;
      image.data[i * 4] = Math.min(255, base[0] * tone);
      image.data[i * 4 + 1] = Math.min(255, base[1] * tone);
      image.data[i * 4 + 2] = Math.min(255, base[2] * tone);
      image.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);

  const weaveRepeat: [number, number] = [repeat[0] * WEAVE_TILES, repeat[1] * WEAVE_TILES];
  const tint = new Color(`rgb(${color[0]}, ${color[1]}, ${color[2]})`);
  return new MeshPhysicalMaterial({
    map: canvasTexture(canvas, { repeat }),
    normalMap: normalTexture(weaveHeight(seed + 5), SIZE, 1.3 * weave, { repeat: weaveRepeat }),
    roughness: 0.92,
    sheen,
    sheenRoughness: 0.75,
    sheenColor: tint.lerp(new Color('#ffffff'), 0.45),
    envMapIntensity: 0.35,
  });
}
