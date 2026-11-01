import { type Texture } from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

/** Knots across the rug's length: each one a few millimetres of wool. */
const KNOTS = 256;
/** Pixels per knot in the final maps. */
const SCALE = 4;
const SIZE = KNOTS * SCALE;

const PALETTE: [number, number, number][] = [
  [46, 52, 72], // faded indigo field
  [142, 82, 60], // rust, from madder over a weak mordant
  [192, 178, 148], // undyed cream wool
  [56, 44, 38], // walnut-dyed outline
  [122, 56, 50], // madder red
  [166, 134, 84], // weld ochre
];

const INDIGO = 'rgb(46,52,72)';
const RUST = 'rgb(142,82,60)';
const CREAM = 'rgb(192,178,148)';
const WALNUT = 'rgb(56,44,38)';
const MADDER = 'rgb(122,56,50)';
const OCHRE = 'rgb(166,134,84)';

/** A stepped diamond `r` knots across its half-width, as a weaver builds it row by row. */
function stepped(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const w = r - Math.abs(dy);
    ctx.fillRect(cx - w, cy + dy, 2 * w + 1, 1);
  }
}

/** Draws the design at one pixel per knot. */
function drawDesign(ctx: CanvasRenderingContext2D) {
  const s = KNOTS;

  // Border, outside in: walnut guard, cream band with a running zigzag, rust guard.
  const field = 32;
  ctx.fillStyle = WALNUT;
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = INDIGO;
  ctx.fillRect(5, 5, s - 10, s - 10);
  ctx.fillStyle = CREAM;
  ctx.fillRect(9, 9, s - 18, s - 18);
  ctx.fillStyle = RUST;
  ctx.fillRect(field - 3, field - 3, s - 2 * (field - 3), s - 2 * (field - 3));
  ctx.fillStyle = INDIGO;
  ctx.fillRect(field, field, s - 2 * field, s - 2 * field);

  // The zigzag in the cream band, stepped a knot at a time.
  ctx.fillStyle = MADDER;
  const mid = 19;
  const amp = 5;
  for (let t = 0; t < s; t++) {
    const phase = t % 16;
    const off = Math.round(((phase < 8 ? phase : 16 - phase) / 8) * 2 * amp - amp);
    const inside = t > 10 && t < s - 11;
    if (!inside) continue;
    ctx.fillRect(t, mid + off, 1, 2);
    ctx.fillRect(t, s - mid - off - 2, 1, 2);
    ctx.fillRect(mid + off, t, 2, 1);
    ctx.fillRect(s - mid - off - 2, t, 2, 1);
  }

  // Diamond lattice in the field, running right into the rust guard.
  ctx.save();
  ctx.beginPath();
  ctx.rect(field, field, s - 2 * field, s - 2 * field);
  ctx.clip();
  const step = s / 8;
  ctx.lineWidth = 2;
  ctx.strokeStyle = RUST;
  for (let i = -8; i <= 16; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + s, s);
    ctx.moveTo(i * step, s);
    ctx.lineTo(i * step + s, 0);
    ctx.stroke();
  }
  // A göz (eye) in every diamond, the dye of its heart changing as the
  // weaver ran short of one yarn; a walnut knot at every crossing.
  const half = step / 2;
  let n = 0;
  for (let gx = 0; gx <= 16; gx++) {
    for (let gy = 0; gy <= 16; gy++) {
      const cx = gx * half;
      const cy = gy * half;
      if ((gx + gy) % 2 === 0) {
        stepped(ctx, cx, cy, 1, WALNUT);
        continue;
      }
      n++;
      stepped(ctx, cx, cy, 7, CREAM);
      stepped(ctx, cx, cy, 5, INDIGO);
      stepped(ctx, cx, cy, 3, n % 3 === 0 ? OCHRE : MADDER);
      ctx.fillStyle = CREAM;
      ctx.fillRect(cx, cy, 1, 1);
    }
  }
  ctx.restore();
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
 * A flat-woven wool kilim: the design woven knot by knot in six yarns, with
 * stepped edges to its motifs, weft ribs, heathered wool, abrash (bands where
 * one dye batch ran out and the next was a shade off), the window side faded
 * by years of sun, a worn grey path to the desk, a stain and caught lint.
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
  const jitter = new Float32Array(KNOTS * KNOTS).map(() => (rng() - 0.5) * 0.1);
  const abrash = fbm(KNOTS, { cellsX: 3, cellsY: 1, octaves: 3, seed: 92 });
  const wear = fbm(SIZE, { cellsX: 4, octaves: 3, seed: 93 });
  const fuzz = fbm(SIZE, { cellsX: 128, octaves: 2, seed: 94 });
  const grime = fbm(SIZE, { cellsX: 6, octaves: 4, seed: 95 });

  for (let y = 0; y < SIZE; y++) {
    const ky = Math.floor(y / SCALE);
    const v = y / SIZE;
    for (let x = 0; x < SIZE; x++) {
      const kx = Math.floor(x / SCALE);
      const u = x / SIZE;
      const k = (ky * KNOTS + kx) * 4;
      const [r, g, b] = nearest(knots[k] ?? 0, knots[k + 1] ?? 0, knots[k + 2] ?? 0);
      const rib = (RIB[x % SCALE] ?? 1) * (WARP[y % SCALE] ?? 1);
      const i = y * SIZE + x;
      // Abrash runs in bands across the weft: one value per knot column.
      const band = 0.92 + (abrash[kx] ?? 0.5) * 0.16;
      // A flattened, greyed path where feet go from the door to the desk.
      const path = Math.exp(-(((u - 0.62) / 0.22) ** 2 + ((v - 0.2) / 0.3) ** 2));
      const dirt = ((grime[i] ?? 0.5) - 0.35) * 0.5 + path * 0.35;
      const worn = 1 + path * 0.05 + ((wear[i] ?? 0.5) - 0.5) * 0.14 - Math.max(0, dirt) * 0.12;
      const tone = rib * band * worn * (1 + (jitter[ky * KNOTS + kx] ?? 0));
      const grey = (r + g + b) / 3;
      // The half nearest the window has lost colour to the sun; worn wool greys too.
      const fade = 0.12 + (1 - u) * 0.16 + path * 0.18;
      // Each ply of yarn takes the dye a little differently.
      const heather = () => 1 + (rng() - 0.5) * 0.09;
      const p = i * 4;
      image.data[p] = Math.min(255, (r + (grey - r) * fade) * tone * heather());
      image.data[p + 1] = Math.min(255, (g + (grey - g) * fade) * tone * heather());
      image.data[p + 2] = Math.min(255, (b + (grey - b) * fade) * tone * heather() * 0.97);
      image.data[p + 3] = 255;
      height[i] = rib * 0.8 + (fuzz[i] ?? 0) * 0.3 - path * 0.06;
    }
  }
  ctx.putImageData(image, 0, 0);

  // An old tea stain, long since scrubbed to a soft brown tide line.
  const stain = ctx.createRadialGradient(SIZE * 0.7, SIZE * 0.66, 4, SIZE * 0.7, SIZE * 0.66, 46);
  stain.addColorStop(0, 'rgba(96,70,40,0.07)');
  stain.addColorStop(0.82, 'rgba(96,70,40,0.1)');
  stain.addColorStop(0.92, 'rgba(80,56,30,0.16)');
  stain.addColorStop(1, 'rgba(80,56,30,0)');
  ctx.fillStyle = stain;
  ctx.beginPath();
  ctx.ellipse(SIZE * 0.7, SIZE * 0.66, 46, 36, 0.4, 0, Math.PI * 2);
  ctx.fill();

  // Lint, hair and fluff caught in the weave: short curled strands.
  ctx.lineCap = 'round';
  for (let n = 0; n < 420; n++) {
    const x = rng() * SIZE;
    const y = rng() * SIZE;
    const length = 3 + rng() * 12;
    const angle = rng() * Math.PI * 2;
    const tone = rng();
    ctx.strokeStyle =
      tone < 0.45
        ? `rgba(225,218,205,${0.25 + rng() * 0.3})`
        : tone < 0.8
          ? `rgba(30,24,20,${0.2 + rng() * 0.3})`
          : `rgba(120,110,100,${0.3 + rng() * 0.3})`;
    ctx.lineWidth = 0.6 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(angle + 1) * length * 0.6,
      y + Math.sin(angle + 1) * length * 0.6,
      x + Math.cos(angle) * length,
      y + Math.sin(angle) * length,
    );
    ctx.stroke();
  }
  return { map: canvasTexture(canvas), normalMap: normalTexture(height, SIZE, 1.6) };
}
