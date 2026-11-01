import { type Texture } from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

/** Knots across the rug's length: each one a few millimetres of wool. */
const KNOTS = 256;
/** Pixels per knot in the final maps. */
const SCALE = 4;
const SIZE = KNOTS * SCALE;

const PALETTE: [number, number, number][] = [
  [47, 53, 82], // indigo field
  [138, 70, 54], // rust
  [196, 176, 138], // undyed cream
  [58, 42, 36], // walnut outline
  [118, 44, 40], // madder red
];

/** Draws the design at one pixel per knot. */
function drawDesign(ctx: CanvasRenderingContext2D) {
  const s = KNOTS;
  ctx.fillStyle = 'rgb(47,53,82)';
  ctx.fillRect(0, 0, s, s);

  // Diamond lattice in the field, with a cream dot at each crossing.
  ctx.save();
  ctx.beginPath();
  ctx.rect(s * 0.14, s * 0.14, s * 0.72, s * 0.72);
  ctx.clip();
  const step = s / 8;
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgb(138,70,54)';
  for (let i = -8; i <= 16; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + s, s);
    ctx.moveTo(i * step, s);
    ctx.lineTo(i * step + s, 0);
    ctx.stroke();
  }
  for (let gx = 0; gx <= 8; gx++) {
    for (let gy = 0; gy <= 8; gy++) {
      const cx = gx * step + ((gy % 2) * step) / 2;
      const cy = gy * step;
      ctx.fillStyle = 'rgb(196,176,138)';
      ctx.fillRect(Math.round(cx) - 2, Math.round(cy) - 2, 4, 4);
      ctx.fillStyle = 'rgb(118,44,40)';
      ctx.fillRect(Math.round(cx + step / 2) - 1, Math.round(cy + step / 2) - 1, 3, 3);
    }
  }
  ctx.restore();

  // Border: a cream band carrying a running zigzag, between rust guard stripes.
  const band = (inset: number, width: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    const at = s * inset;
    ctx.strokeRect(at, at, s - 2 * at, s - 2 * at);
  };
  band(0.075, s * 0.08, 'rgb(196,176,138)');
  band(0.032, 3, 'rgb(58,42,36)');
  band(0.118, 3, 'rgb(138,70,54)');
  ctx.strokeStyle = 'rgb(118,44,40)';
  ctx.lineWidth = 2;
  const zig = (from: [number, number], to: [number, number]) => {
    const n = 24;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = (i % 2 ? 1 : -1) * s * 0.018;
      const x = from[0] + (to[0] - from[0]) * t + (from[1] === to[1] ? 0 : off);
      const y = from[1] + (to[1] - from[1]) * t + (from[1] === to[1] ? off : 0);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  const a = s * 0.075;
  const b = s - a;
  zig([a, a], [b, a]);
  zig([a, b], [b, b]);
  zig([a, a], [a, b]);
  zig([b, a], [b, b]);
}

/** Snaps every knot to the nearest dyed yarn, so motifs step like real weaving. */
function nearest(r: number, g: number, b: number): [number, number, number] {
  let best = PALETTE[0] ?? [0, 0, 0];
  let bestDistance = Infinity;
  for (const colour of PALETTE) {
    const d = (colour[0] - r) ** 2 + (colour[1] - g) ** 2 + (colour[2] - b) ** 2;
    if (d < bestDistance) {
      bestDistance = d;
      best = colour;
    }
  }
  return best;
}

/** How a weft row catches the light across one knot: ridged, darker in the gaps. */
const RIB = [0.82, 1, 1.02, 0.9];
const WARP = [0.97, 1, 1, 0.95];

/**
 * A flat-woven wool kilim: the design woven knot by knot in five yarns, with
 * stepped edges to its motifs, weft ribs, abrash (bands where one dye batch
 * ran out and the next was a shade off), a worn path and specks of dust.
 * The weft runs across the rug, so its ribs lie along the canvas's y axis.
 */
export function rugTextures(): { map: Texture; normalMap: Texture } {
  const design = createCanvas(KNOTS);
  drawDesign(design.ctx);
  const knots = design.ctx.getImageData(0, 0, KNOTS, KNOTS).data;

  const { canvas, ctx } = createCanvas(SIZE);
  const image = ctx.createImageData(SIZE, SIZE);
  const height = new Float32Array(SIZE * SIZE);
  const rng = createRng(91);
  const jitter = new Float32Array(KNOTS * KNOTS).map(() => (rng() - 0.5) * 0.08);
  const abrash = fbm(KNOTS, { cellsX: 3, cellsY: 1, octaves: 3, seed: 92 });
  const wear = fbm(SIZE, { cellsX: 4, octaves: 3, seed: 93 });
  const fuzz = fbm(SIZE, { cellsX: 128, octaves: 2, seed: 94 });

  for (let y = 0; y < SIZE; y++) {
    const ky = Math.floor(y / SCALE);
    for (let x = 0; x < SIZE; x++) {
      const kx = Math.floor(x / SCALE);
      const k = (ky * KNOTS + kx) * 4;
      const [r, g, b] = nearest(knots[k] ?? 0, knots[k + 1] ?? 0, knots[k + 2] ?? 0);
      const rib = (RIB[x % SCALE] ?? 1) * (WARP[y % SCALE] ?? 1);
      const i = y * SIZE + x;
      // Abrash runs in bands across the weft: one value per knot column.
      const band = 0.94 + (abrash[kx] ?? 0.5) * 0.12;
      // A lighter, flattened path towards the desk.
      const path = Math.exp(-(((x / SIZE - 0.62) / 0.22) ** 2 + ((y / SIZE - 0.2) / 0.3) ** 2));
      const worn = 1 + path * 0.1 + ((wear[i] ?? 0.5) - 0.5) * 0.12;
      const tone = rib * band * worn * (1 + (jitter[ky * KNOTS + kx] ?? 0));
      const grey = (r + g + b) / 3;
      // Worn wool also loses a little of its colour.
      const fade = path * 0.18;
      const p = i * 4;
      image.data[p] = Math.min(255, (r + (grey - r) * fade) * tone);
      image.data[p + 1] = Math.min(255, (g + (grey - g) * fade) * tone);
      image.data[p + 2] = Math.min(255, (b + (grey - b) * fade) * tone);
      image.data[p + 3] = 255;
      height[i] = rib * 0.8 + (fuzz[i] ?? 0) * 0.25 - path * 0.05;
    }
  }
  // Dust and lint caught in the weave.
  for (let n = 0; n < 900; n++) {
    const x = Math.floor(rng() * SIZE);
    const y = Math.floor(rng() * SIZE);
    const p = (y * SIZE + x) * 4;
    const light = rng() < 0.6;
    for (let c = 0; c < 3; c++) {
      const v = image.data[p + c] ?? 0;
      image.data[p + c] = light ? Math.min(255, v + 40) : v * 0.7;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { map: canvasTexture(canvas), normalMap: normalTexture(height, SIZE, 1.6) };
}
