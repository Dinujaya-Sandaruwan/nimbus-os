import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** A seamless tile, repeated over the board at about 1800 texels a metre. */
const SIZE = 1024;
const REPEAT: [number, number] = [2, 1.6];
/** Granules per tile edge: a cell is 6.4 texels, about 3.5 mm on the board. */
const CELLS = 160;
const CELL = SIZE / CELLS;
/** Coarse grid for tonal patches, so the board isn't evenly mottled. */
const PATCH = 64;

type Rgb = [number, number, number];
const DARK: Rgb = [122, 92, 62];
const LIGHT: Rgb = [170, 136, 98];
const FLECK: Rgb = [88, 62, 40];
const PALE: Rgb = [184, 152, 112];
const HOLE: Rgb = [52, 36, 24];

const smooth = (edge: number, x: number) => {
  const t = Math.min(1, Math.max(0, x / edge));
  return t * t * (3 - 2 * t);
};

/** Wrapping bilinear value noise in [0, 1], sampled onto a PATCH × PATCH grid. */
function patchGrid(cells: number, seed: number): Float32Array {
  const rng = createRng(seed);
  const grid = Float32Array.from({ length: cells * cells }, () => rng());
  const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)] ?? 0;
  const out = new Float32Array(PATCH * PATCH);
  for (let py = 0; py < PATCH; py++) {
    for (let px = 0; px < PATCH; px++) {
      const x = (px / PATCH) * cells;
      const y = (py / PATCH) * cells;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const tx = x - x0;
      const ty = y - y0;
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
      const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
      out[py * PATCH + px] = top + (bottom - top) * ty;
    }
  }
  return out;
}

/**
 * Cork board: pressed granules of varied size and tone with dark crevices
 * between them, the odd dark fleck or pale grain, old pin holes, and a
 * normal map from the same granules so the relief catches the light.
 */
export function corkMaps() {
  const rng = createRng(21);
  const count = CELLS * CELLS;
  // Per granule: where its centre sits in the cell, its tone, height and kind.
  const fx = new Float32Array(count);
  const fy = new Float32Array(count);
  const tone = new Float32Array(count);
  const lift = new Float32Array(count);
  const kind = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    fx[i] = rng();
    fy[i] = rng();
    tone[i] = rng();
    lift[i] = 0.45 + rng() * 0.55;
    kind[i] = rng();
  }
  const broad = patchGrid(4, 23);
  const fine = patchGrid(16, 24);
  const grain = Float32Array.from({ length: 4096 }, () => 0.96 + rng() * 0.08);

  const { canvas, ctx } = createCanvas(SIZE);
  const image = ctx.createImageData(SIZE, SIZE);
  const pixels = image.data;
  const height = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y++) {
    const gy = y / CELL;
    const cy = Math.floor(gy);
    const patchRow = Math.floor((y / SIZE) * PATCH) * PATCH;
    for (let x = 0; x < SIZE; x++) {
      const gx = x / CELL;
      const cx = Math.floor(gx);
      // Nearest and second-nearest granule centres (Worley noise), wrapping so the tile is seamless.
      let d1 = 9;
      let d2 = 9;
      let id = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = (cy + oy + CELLS) % CELLS;
        for (let ox = -1; ox <= 1; ox++) {
          const cell = ny * CELLS + ((cx + ox + CELLS) % CELLS);
          const dx = cx + ox + (fx[cell] ?? 0) - gx;
          const dy = cy + oy + (fy[cell] ?? 0) - gy;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            id = cell;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }
      const edge = Math.sqrt(d2) - Math.sqrt(d1);
      const p = patchRow + Math.floor((x / SIZE) * PATCH);
      const t = Math.min(
        1,
        Math.max(
          0,
          0.25 +
            (tone[id] ?? 0) * 0.45 +
            ((broad[p] ?? 0.5) - 0.5) * 0.35 +
            ((fine[p] ?? 0.5) - 0.5) * 0.25,
        ),
      );
      const g = kind[id] ?? 0;
      const colour: Rgb =
        g < 0.035
          ? FLECK
          : g > 0.975
            ? PALE
            : [
                DARK[0] + (LIGHT[0] - DARK[0]) * t,
                DARK[1] + (LIGHT[1] - DARK[1]) * t,
                DARK[2] + (LIGHT[2] - DARK[2]) * t,
              ];
      // Crevices between granules sit in shadow.
      const shade = (0.84 + 0.16 * smooth(0.3, edge)) * (grain[(x * 7 + y * 131) & 4095] ?? 1);
      const i = (y * SIZE + x) * 4;
      pixels[i] = colour[0] * shade;
      pixels[i + 1] = colour[1] * shade;
      pixels[i + 2] = colour[2] * shade;
      pixels[i + 3] = 255;
      height[y * SIZE + x] = (lift[id] ?? 0) * smooth(0.4, edge);
    }
  }

  // Old pin holes: small dark pits with a slightly raised rim.
  for (let n = 0; n < 24; n++) {
    const hx = rng() * SIZE;
    const hy = rng() * SIZE;
    const r = 1.4 + rng() * 1.2;
    for (let y = Math.floor(hy - r * 2); y <= hy + r * 2; y++) {
      for (let x = Math.floor(hx - r * 2); x <= hx + r * 2; x++) {
        const d = Math.hypot(x - hx, y - hy) / r;
        if (d > 2) continue;
        const k = ((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE);
        const i = k * 4;
        if (d < 1) {
          const a = 1 - d * 0.4;
          pixels[i] = (pixels[i] ?? 0) * (1 - a) + HOLE[0] * a;
          pixels[i + 1] = (pixels[i + 1] ?? 0) * (1 - a) + HOLE[1] * a;
          pixels[i + 2] = (pixels[i + 2] ?? 0) * (1 - a) + HOLE[2] * a;
          height[k] = 0;
        } else {
          height[k] = Math.max(height[k] ?? 0, 0.9 * (2 - d));
        }
      }
    }
  }
  ctx.putImageData(image, 0, 0);

  return {
    map: canvasTexture(canvas, { repeat: REPEAT }),
    normalMap: normalTexture(height, SIZE, 0.7, { repeat: REPEAT }),
  };
}
