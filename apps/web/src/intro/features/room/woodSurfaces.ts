import {
  canvasTexture,
  createCanvas,
  fieldTexture,
  normalTexture,
} from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

import { type SurfaceMaps } from './textures';

type Rgb = [number, number, number];

/** One board in the tile. The grain runs down the texture (along v). */
interface Board {
  /** First and one-past-last pixel column. */
  x0: number;
  x1: number;
  /** First pixel row and length in rows; a board may wrap round the tile. */
  y0: number;
  rows: number;
  /** Lightness, warmth and sheen of this board against its neighbours, about -1..1. */
  tone: number;
  warmth: number;
  rough: number;
  /** Flat-sawn boards show nested cathedral arches; rift-sawn ones straight lines. */
  flat: boolean;
  /** Where the arches peak across the board, 0..1. */
  centre: number;
  /** How tightly the arches curve, and how fast they step along the board. */
  arch: number;
  advance: number;
  /** Growth rings across the board. */
  rings: number;
  /** Offset into the shared noise, so no two boards share a figure. */
  ox: number;
  oy: number;
}

interface WoodSpec {
  size: number;
  boards: Board[];
  dark: Rgb;
  light: Rgb;
  /** A hairline gap and eased edge round each board (floorboards) or a glued slab. */
  gaps: boolean;
  /** Open pores per pixel: tiny dark flecks along the grain. */
  pores: number;
  /** How far the grain stands proud: 1 for worn boards, less under a thick lacquer. */
  relief: number;
  /** Base roughness of the finish. */
  roughness: number;
  seed: number;
}

interface WoodFields {
  size: number;
  /** Lightness 0..1 and warmth -1..1 per pixel. */
  tone: Float32Array;
  warmth: Float32Array;
  height: Float32Array;
  rough: Float32Array;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Real growth rings: each ring fades from pale earlywood into a band of dark
 * latewood that ends sharply where the next year's earlywood starts. The
 * rings follow the board's cut (arches or lines), wander with a long, slow
 * wobble, and carry fine fibre streaks that run unbroken down the board.
 */
function growWood(spec: WoodSpec): WoodFields {
  const { size, boards, seed } = spec;
  const wobble = fbm(size, { cellsX: 6, cellsY: 2, octaves: 3, gain: 0.5, seed });
  const fibre = fbm(size, { cellsX: 320, cellsY: 3, octaves: 2, gain: 0.45, seed: seed + 1 });
  const strand = fbm(size, { cellsX: 48, cellsY: 2, octaves: 3, gain: 0.55, seed: seed + 5 });
  const figure = fbm(size, { cellsX: 10, cellsY: 2, octaves: 2, gain: 0.5, seed: seed + 2 });
  const wear = fbm(size, { cellsX: 5, octaves: 3, seed: seed + 3 });

  const index = new Int16Array(size * size);
  boards.forEach((board, n) => {
    for (let r = 0; r < board.rows; r++) {
      const row = ((board.y0 + r) % size) * size;
      for (let x = board.x0; x < board.x1; x++) index[row + x] = n;
    }
  });

  const tone = new Float32Array(size * size);
  const warmth = new Float32Array(size * size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const board = boards[index[i] ?? 0];
      if (!board) continue;
      const across = x - board.x0;
      const along = (y - board.y0 + size) % size;
      const u = across / (board.x1 - board.x0);
      const j = ((y + board.oy) % size) * size + ((x + board.ox) % size);
      const warp = (wobble[j] ?? 0.5) - 0.5;
      const v = board.flat
        ? (u - board.centre) ** 2 * board.arch + (along / size) * board.advance + warp * 0.3
        : u + warp * 0.1;
      const ring = (((v * board.rings) % 1) + 1) % 1;
      const late = smoothstep(0.62, 1, ring) ** 2;
      const streak = (fibre[j] ?? 0.5) - 0.5;
      const band = (strand[j] ?? 0.5) - 0.5;
      const shade = (figure[j] ?? 0.5) - 0.5;
      let t = 0.58 + board.tone * 0.1 + shade * 0.1 - late * 0.2 + streak * 0.035 + band * 0.12;
      let h = (streak * 0.08 + band * 0.1 - late * 0.06) * spec.relief;
      let r = spec.roughness + board.rough * 0.05 + ((wear[i] ?? 0.5) - 0.5) * 0.1 + late * 0.03;

      if (spec.gaps) {
        const edge = Math.min(across, board.x1 - 1 - across, along, board.rows - 1 - along);
        if (edge < 1) {
          // The gap itself: a dark hairline, matte, sunk a touch.
          t *= 0.3;
          h -= 0.12;
          r = 0.95;
        } else if (edge < 2) {
          // The eased edge either side, rolling away from the light.
          t *= 0.8;
          h -= 0.05;
        }
      }
      tone[i] = Math.min(Math.max(t, 0), 1);
      warmth[i] = board.warmth;
      height[i] = h;
      rough[i] = r;
    }
  }

  // Open pores: faint dark specks one pixel wide, running with the grain and
  // fading in and out along their length. Colour and sheen only: a one-pixel
  // dip in the normal map catches a lamp as a row of bright dashes.
  const rng = createRng(seed + 4);
  const count = Math.round(spec.pores * size * size);
  for (let p = 0; p < count; p++) {
    const px = Math.floor(rng() * size);
    const py = Math.floor(rng() * size);
    const length = 2 + Math.floor(rng() * 5);
    const depth = 0.06 + rng() * 0.08;
    for (let k = 0; k < length; k++) {
      const i = ((py + k) % size) * size + px;
      const fade = Math.sin(((k + 0.5) / length) * Math.PI);
      tone[i] = (tone[i] ?? 0) * (1 - depth * fade);
      rough[i] = (rough[i] ?? 0) + 0.05 * fade;
    }
  }
  return { size, tone, warmth, height, rough };
}

function bake(
  fields: WoodFields,
  dark: Rgb,
  light: Rgb,
  normalStrength: number,
  repeat: [number, number],
): SurfaceMaps {
  const { size, tone, warmth } = fields;
  const { canvas, ctx } = createCanvas(size);
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const t = tone[i] ?? 0;
    const w = (warmth[i] ?? 0) * 0.07;
    image.data[i * 4] = (dark[0] + (light[0] - dark[0]) * t) * (1 + w);
    image.data[i * 4 + 1] = dark[1] + (light[1] - dark[1]) * t;
    image.data[i * 4 + 2] = (dark[2] + (light[2] - dark[2]) * t) * (1 - w);
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return {
    map: canvasTexture(canvas, { repeat }),
    roughnessMap: fieldTexture(fields.rough, size, (v) => v, { repeat }),
    normalMap: normalTexture(fields.height, size, normalStrength, { repeat }),
  };
}

function randomBoard(rng: () => number, size: number, x0: number, x1: number): Board {
  const flat = rng() < 0.7;
  return {
    x0,
    x1,
    y0: 0,
    rows: size,
    tone: rng() * 2 - 1,
    warmth: rng() * 2 - 1,
    rough: rng() * 2 - 1,
    flat,
    centre: 0.2 + rng() * 0.6,
    arch: 2.5 + rng() * 3,
    advance: 0.4 + rng() * 0.9,
    rings: flat ? 10 + rng() * 7 : 22 + rng() * 14,
    ox: Math.floor(rng() * size),
    oy: Math.floor(rng() * size),
  };
}

/**
 * Engineered oak floorboards stained dark. The tile is six boards wide and
 * two lengths long; each column breaks at a different place so the butt
 * joints stagger, and every board has its own cut, colour and sheen.
 */
export function floorboardMaps(seed: number, repeat: [number, number]): SurfaceMaps {
  const size = 1024;
  const columns = 6;
  const rng = createRng(seed);
  const boards: Board[] = [];
  for (let c = 0; c < columns; c++) {
    const x0 = Math.round((c * size) / columns);
    const x1 = Math.round(((c + 1) * size) / columns);
    const start = Math.floor(rng() * size);
    const split = Math.round((0.36 + rng() * 0.28) * size);
    boards.push(
      { ...randomBoard(rng, size, x0, x1), y0: start, rows: split },
      { ...randomBoard(rng, size, x0, x1), y0: (start + split) % size, rows: size - split },
    );
  }
  const fields = growWood({
    size,
    boards,
    dark: [30, 20, 13],
    light: [104, 72, 47],
    gaps: true,
    pores: 0.02,
    relief: 1,
    roughness: 0.56,
    seed,
  });
  return bake(fields, [30, 20, 13], [104, 72, 47], 3, repeat);
}

/** A small dent: the finish pushed in and a shade darker where it crushed. */
function dent(fields: WoodFields, cx: number, cy: number, radius: number) {
  const { size, tone, height } = fields;
  const reach = Math.ceil(radius * 2.5);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const g = Math.exp(-(dx * dx + dy * dy) / (2 * radius * radius));
      const i = ((cy + dy + size) % size) * size + ((cx + dx + size) % size);
      height[i] = (height[i] ?? 0) - 0.5 * g;
      tone[i] = (tone[i] ?? 0) * (1 - 0.08 * g);
    }
  }
}

/** A hairline scratch through the lacquer: a touch paler and rougher. */
function scratch(fields: WoodFields, rng: () => number) {
  const { size, tone, rough } = fields;
  let x = rng() * size;
  let y = rng() * size;
  const angle = rng() * Math.PI;
  const length = 30 + rng() * 140;
  const bend = (rng() - 0.5) * 0.004;
  for (let k = 0; k < length; k++) {
    const a = angle + bend * k;
    x += Math.cos(a);
    y += Math.sin(a);
    const i = ((Math.floor(y) + size) % size) * size + ((Math.floor(x) + size) % size);
    tone[i] = Math.min((tone[i] ?? 0) * 1.06 + 0.01, 1);
    rough[i] = (rough[i] ?? 0) + 0.12;
  }
}

/**
 * A solid walnut top glued up from five staves of uneven width, each with
 * its own figure, under a satin lacquer. Years of use leave a few dents and
 * hairline scratches.
 */
export function deskTopMaps(seed: number): SurfaceMaps {
  const size = 1024;
  const rng = createRng(seed);
  const widths = Array.from({ length: 5 }, () => 0.75 + rng() * 0.5);
  const total = widths.reduce((sum, w) => sum + w, 0);
  const boards: Board[] = [];
  let edge = 0;
  widths.forEach((w, n) => {
    const x1 = n === widths.length - 1 ? size : Math.round(edge + (w / total) * size);
    boards.push({ ...randomBoard(rng, size, edge, x1), advance: 0.2 + rng() * 0.4 });
    edge = x1;
  });
  const dark: Rgb = [40, 26, 18];
  const light: Rgb = [122, 84, 56];
  const fields = growWood({
    size,
    boards,
    dark,
    light,
    gaps: false,
    pores: 0.015,
    relief: 0.2,
    roughness: 0.42,
    seed,
  });
  for (let n = 0; n < 9; n++)
    dent(fields, Math.floor(rng() * size), Math.floor(rng() * size), 1.2 + rng() * 2);
  for (let n = 0; n < 14; n++) scratch(fields, rng);
  return bake(fields, dark, light, 2.5, [1, 1]);
}
