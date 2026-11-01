import { MeshStandardMaterial, type Texture } from 'three';

import {
  canvasTexture,
  createCanvas,
  fieldTexture,
  normalTexture,
  paintField,
} from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

type Rgb = [number, number, number];

export interface SurfaceMaps {
  map: Texture;
  roughnessMap: Texture;
  normalMap: Texture;
}

/** How many times finer the orange peel tiles than the paint's colour. */
const PEEL_DENSITY = 8;

/**
 * Painted plaster: a slightly blotchy satin sheen between two paint tones,
 * over a roller's orange peel a couple of millimetres across. The peel tiles
 * on its own, much finer than the colour, and is barely raised, so it only
 * shows where light grazes the wall.
 */
export function plasterMaps(repeat: [number, number], paint: [Rgb, Rgb]): SurfaceMaps {
  const size = 512;
  const blotch = fbm(size, { cellsX: 3, octaves: 3, seed: 12 });
  const peel = fbm(size, { cellsX: 128, octaves: 2, gain: 0.45, seed: 11 });
  const { canvas, ctx } = createCanvas(size);
  paintField(ctx, blotch, size, paint[0], paint[1]);
  return {
    map: canvasTexture(canvas, { repeat }),
    roughnessMap: fieldTexture(blotch, size, (v) => 0.82 + v * 0.12, { repeat }),
    normalMap: normalTexture(peel, size, 0.035, {
      repeat: [repeat[0] * PEEL_DENSITY, repeat[1] * PEEL_DENSITY],
    }),
  };
}

interface WoodOptions {
  planks: number;
  dark: Rgb;
  light: Rgb;
  seed: number;
  /** Plank seams and butt joints (floorboards) or one continuous slab (desk). */
  seams: boolean;
  /** How strongly the growth rings stand out, 0 to 1; 0.35 unless set. */
  rings?: number;
  /** Texture size in pixels; 512 unless set. Larger for a big slab seen close up. */
  size?: number;
  /** Grain lines per unit of noise; 18 unless set. */
  lines?: number;
  /** Open pores: short dark flecks along the grain, as on walnut and oak; 0 unless set. */
  pores?: number;
  /** Noise octaves in the grain; 4 unless set. Fewer gives smoother, longer lines. */
  octaves?: number;
  /**
   * Noise cells across the grain; 64 per 512 px unless set. Few cells with many
   * lines draws long, meandering growth rings, as on a flat-sawn board.
   */
  grainCells?: number;
}

/** Wood with grain running along v. */
export function woodMaps(options: WoodOptions, repeat: [number, number]): SurfaceMaps {
  const {
    planks,
    dark,
    light,
    seed,
    seams,
    rings = 0.35,
    size = 512,
    lines: lineCount = 18,
  } = options;
  const pores = options.pores ?? 0;
  const grain = fbm(size, {
    cellsX: options.grainCells ?? (64 * size) / 512,
    cellsY: 2,
    octaves: options.octaves ?? 4,
    gain: 0.6,
    seed,
  });
  const figure = fbm(size, { cellsX: 6, cellsY: 1, octaves: 3, seed: seed + 1 });
  const rng = createRng(seed + 2);
  const plankTone = Array.from({ length: planks }, () => rng() * 0.5 - 0.25);
  const plankJoint = Array.from({ length: planks }, () => rng());
  const plankWidth = size / planks;

  const color = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const plank = Math.floor(x / plankWidth);
      const lines =
        Math.sin(((grain[i] ?? 0) * lineCount + (figure[i] ?? 0) * 6) * Math.PI) * 0.5 + 0.5;
      let tone =
        0.35 + (lines - 0.5) * rings + 0.175 + (figure[i] ?? 0) * 0.3 + (plankTone[plank] ?? 0);
      let h = lines * 0.6 * (rings / 0.35);
      if (seams) {
        const inPlank = x - plank * plankWidth;
        const joint = Math.abs(y / size - (plankJoint[plank] ?? 0));
        if (inPlank < 1.5 || joint < 0.003) {
          tone *= 0.35;
          h = -1;
        }
      }
      color[i] = Math.max(0, Math.min(1, tone));
      height[i] = h;
    }
  }
  // Pores: short dark flecks running with the grain.
  const poreRng = createRng(seed + 3);
  const poreCount = Math.round((pores * size * size) / 60);
  for (let p = 0; p < poreCount; p++) {
    const px = Math.floor(poreRng() * size);
    const py = Math.floor(poreRng() * size);
    const length = 2 + Math.floor(poreRng() * 9);
    const depth = 0.6 + poreRng() * 0.25;
    for (let k = 0; k < length; k++) {
      const i = ((py + k) % size) * size + px;
      color[i] = (color[i] ?? 0) * depth;
      height[i] = (height[i] ?? 0) - 0.04;
    }
  }

  const { canvas, ctx } = createCanvas(size);
  paintField(ctx, color, size, dark, light);
  return {
    map: canvasTexture(canvas, { repeat }),
    roughnessMap: fieldTexture(color, size, (v) => 0.72 - v * 0.3, { repeat }),
    normalMap: normalTexture(height, size, 1.2, { repeat }),
  };
}

/** Light oak with a straight grain, for the bed, the bedside table and the wardrobe. */
export function oak(seed: number): MeshStandardMaterial {
  const maps = woodMaps(
    { planks: 1, dark: [74, 50, 32], light: [148, 108, 72], seed, seams: false },
    [1, 1],
  );
  return new MeshStandardMaterial({ ...maps, roughness: 1, envMapIntensity: 0.8 });
}

/** Corrugated cardboard with a strip of packing tape. */
export function cardboardTexture(seed: number): Texture {
  const size = 256;
  const field = fbm(size, { cellsX: 16, octaves: 3, seed });
  const { canvas, ctx } = createCanvas(size);
  paintField(ctx, field, size, [118, 84, 50], [150, 112, 70]);
  ctx.fillStyle = 'rgba(210, 190, 150, 0.55)';
  ctx.fillRect(size * 0.42, 0, size * 0.16, size);
  ctx.strokeStyle = 'rgba(40, 25, 10, 0.5)';
  ctx.lineWidth = 3;
  ctx.font = '600 22px "Inter Variable", sans-serif';
  ctx.fillStyle = 'rgba(30, 20, 10, 0.6)';
  ctx.fillText('THIS SIDE UP', 20, size - 30);
  ctx.beginPath();
  ctx.moveTo(40, 60);
  ctx.lineTo(40, 20);
  ctx.moveTo(28, 34);
  ctx.lineTo(40, 20);
  ctx.lineTo(52, 34);
  ctx.stroke();
  return canvasTexture(canvas);
}

/** A takeaway pizza box lid: kraft board, a red print and a grease stain. */
export function pizzaLidTexture(): Texture {
  const size = 512;
  const field = fbm(size, { cellsX: 12, octaves: 3, seed: 31 });
  const { canvas, ctx } = createCanvas(size);
  paintField(ctx, field, size, [176, 140, 98], [206, 172, 128]);

  // Grease soaking through from underneath.
  const stain = ctx.createRadialGradient(360, 330, 10, 360, 330, 90);
  stain.addColorStop(0, 'rgba(110, 72, 30, 0.35)');
  stain.addColorStop(0.7, 'rgba(110, 72, 30, 0.18)');
  stain.addColorStop(1, 'rgba(110, 72, 30, 0)');
  ctx.fillStyle = stain;
  ctx.fillRect(0, 0, size, size);

  const red = 'rgba(168, 38, 36, 0.88)';
  ctx.strokeStyle = red;
  ctx.lineWidth = 10;
  ctx.strokeRect(26, 26, size - 52, size - 52);
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 44, size - 88, size - 88);

  ctx.fillStyle = red;
  ctx.textAlign = 'center';
  ctx.font = '700 italic 92px "Inter Variable", sans-serif';
  ctx.fillText('Nonna', size / 2, 210);
  ctx.font = '700 40px "Inter Variable", sans-serif';
  ctx.fillText('P I Z Z A', size / 2, 268);

  // A slice, drawn as a line print.
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(size / 2 - 60, 310);
  ctx.quadraticCurveTo(size / 2, 290, size / 2 + 60, 310);
  ctx.lineTo(size / 2, 420);
  ctx.closePath();
  ctx.stroke();
  for (const [x, y] of [
    [-18, 330],
    [16, 345],
    [-2, 375],
  ] as const) {
    ctx.beginPath();
    ctx.arc(size / 2 + x, y, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '600 20px "Inter Variable", sans-serif';
  ctx.fillText('HOT · FRESH · TO YOUR DOOR', size / 2, 460);
  return canvasTexture(canvas);
}
