import { type Texture } from 'three';

import { type Canvas2D, canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';

/** Colour (with the leaf's outline in its alpha) and a grey bump map of its veins. */
export interface LeafTextures {
  map: Texture;
  bumpMap: Texture;
  /**
   * Half the blade's width on each texture row, as a share of the texture's
   * width (0 to 0.5), bottom row first: lets the leaf mesh hug the outline.
   */
  widths: Float32Array;
}

/** How far along in life a leaf is: fresh and pale, in its prime, or yellowing. */
export type LeafAge = 'young' | 'mature' | 'old';

type Rgb = [number, number, number];

/**
 * Leaf drawing space: `n` runs across the blade from -1 (left edge) to 1,
 * `t` along it from 0 (base, bottom of the canvas) to 1 (tip, top).
 */
interface Frame {
  w: number;
  h: number;
  x(n: number): number;
  y(t: number): number;
}

function frame(w: number, h: number): Frame {
  return { w, h, x: (n) => w / 2 + n * w * 0.47, y: (t) => h * (0.985 - 0.97 * t) };
}

/** Right half of a leaf outline, base to tip, as cubic curves in (n, t). */
interface Outline {
  start: [number, number];
  curves: [number, number, number, number, number, number][];
}

/** Traces the full outline: the right half up to the tip, then mirrored back down. */
function tracePath(ctx: CanvasRenderingContext2D, f: Frame, o: Outline): void {
  ctx.beginPath();
  ctx.moveTo(f.x(o.start[0]), f.y(o.start[1]));
  const ends: [number, number][] = [o.start];
  for (const [ax, at, bx, bt, x, t] of o.curves) {
    ctx.bezierCurveTo(f.x(ax), f.y(at), f.x(bx), f.y(bt), f.x(x), f.y(t));
    ends.push([x, t]);
  }
  for (let k = o.curves.length - 1; k >= 0; k--) {
    const curve = o.curves[k];
    const end = ends[k];
    if (!curve || !end) continue;
    const [ax, at, bx, bt] = curve;
    ctx.bezierCurveTo(f.x(-bx), f.y(bt), f.x(-ax), f.y(at), f.x(-end[0]), f.y(end[1]));
  }
  ctx.closePath();
}

function rgb([r, g, b]: Rgb, alpha = 1): string {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Uneven tone over the painted blade: brightness drifts with low-frequency
 * noise and, when `tint` is set, patches drift towards another colour
 * (yellowing, or a fresh leaf's lime).
 */
function mottle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  seed: number,
  amount: number,
  tint?: { to: Rgb; strength: number },
): void {
  const size = Math.max(w, h);
  const tone = fbm(size, { cellsX: 5, octaves: 4, seed });
  const patch = fbm(size, { cellsX: 3, octaves: 3, seed: seed + 7 });
  const image = ctx.getImageData(0, 0, w, h);
  const data = image.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if ((data[i + 3] ?? 0) === 0) continue;
      const k = y * size + x;
      const shade = 1 + ((tone[k] ?? 0.5) - 0.5) * amount;
      let r = (data[i] ?? 0) * shade;
      let g = (data[i + 1] ?? 0) * shade;
      let b = (data[i + 2] ?? 0) * shade;
      if (tint) {
        const p = Math.max(0, Math.min(1, ((patch[k] ?? 0.5) - 0.35) * 2.2)) * tint.strength;
        r += (tint.to[0] - r) * p;
        g += (tint.to[1] - g) * p;
        b += (tint.to[2] - b) * p;
      }
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Darker or browner rim just inside the outline. */
function margin(
  ctx: CanvasRenderingContext2D,
  f: Frame,
  o: Outline,
  color: Rgb,
  width: number,
  alpha: number,
) {
  ctx.save();
  tracePath(ctx, f, o);
  ctx.clip();
  ctx.strokeStyle = rgb(color, alpha);
  ctx.lineWidth = width;
  tracePath(ctx, f, o);
  ctx.stroke();
  ctx.restore();
}

/** Midrib as a tapering wedge from the base to near the tip. */
function midrib(
  ctx: CanvasRenderingContext2D,
  f: Frame,
  from: number,
  to: number,
  base: number,
  tip: number,
  style: string,
) {
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.moveTo(f.x(0) - base / 2, f.y(from));
  ctx.lineTo(f.x(0) - tip / 2, f.y(to));
  ctx.lineTo(f.x(0) + tip / 2, f.y(to));
  ctx.lineTo(f.x(0) + base / 2, f.y(from));
  ctx.closePath();
  ctx.fill();
}

/** Half-width of the opaque blade on each row, scanning the alpha outwards from the edges. */
function rowWidths({ canvas, ctx }: Canvas2D): Float32Array {
  const { width: w, height: h } = canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const widths = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let reach = 0;
    for (let x = 0; x < w; x++) {
      if ((data[(y * w + x) * 4 + 3] ?? 0) > 8) reach = Math.max(reach, Math.abs(x + 0.5 - w / 2));
    }
    widths[h - 1 - y] = Math.min(0.5, (reach + 2) / w);
  }
  return widths;
}

function finish(color: Canvas2D, bump: Canvas2D): LeafTextures {
  return {
    map: canvasTexture(color.canvas),
    bumpMap: canvasTexture(bump.canvas, { color: false }),
    widths: rowWidths(color),
  };
}

/** Grey bump canvas; veins are drawn darker into it so they read as grooves. */
function bumpCanvas(w: number, h: number): Canvas2D {
  const bump = createCanvas(w, h);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, w, h);
  return bump;
}

// ---------------------------------------------------------------- Monstera

const MONSTERA: Outline = {
  start: [0, 0.14],
  curves: [
    [0.1, 0.03, 0.42, -0.01, 0.7, 0.09],
    [0.98, 0.2, 1.02, 0.52, 0.82, 0.73],
    [0.62, 0.92, 0.22, 0.97, 0, 1],
  ],
};

/** Where on the canvas the monstera's stalk meets the blade, as a share of its length. */
export const MONSTERA_STALK = 0.14;

const MONSTERA_COLORS: Record<LeafAge, { base: Rgb; vein: Rgb; tint?: Rgb }> = {
  young: { base: [76, 124, 54], vein: [150, 182, 104], tint: [110, 150, 62] },
  mature: { base: [32, 70, 34], vein: [104, 138, 76], tint: [24, 54, 30] },
  old: { base: [168, 150, 60], vein: [214, 196, 116], tint: [92, 112, 46] },
};

/** Lateral vein from the midrib at `t0` out past the margin; `s` runs 0 to 1 along it. */
function monsteraVein(t0: number, s: number, side: number): [number, number] {
  const rise = -0.02 + 0.3 * t0;
  const a = (1 - s) * (1 - s);
  const b = 2 * (1 - s) * s;
  const c = s * s;
  return [side * (b * 0.42 + c * 1.14), a * t0 + b * (t0 + rise * 0.4) + c * (t0 + rise)];
}

/**
 * Monstera deliciosa leaf: heart-shaped with lobes either side of the stalk,
 * pale lateral veins, and (once mature) splits running in from the margin
 * between the veins plus a row of small holes by the midrib.
 */
export function monsteraLeafTextures(options: {
  seed: number;
  splits: number;
  holes: boolean;
  age: LeafAge;
}): LeafTextures {
  const { seed, splits, holes, age } = options;
  const size = 512;
  const f = frame(size, size);
  const rng = createRng(seed);
  const colors = MONSTERA_COLORS[age];
  const color = createCanvas(size);
  const bump = bumpCanvas(size, size);
  const { ctx } = color;

  tracePath(ctx, f, MONSTERA);
  ctx.fillStyle = rgb(colors.base);
  ctx.fill();
  mottle(ctx, size, size, seed * 13 + 1, 0.22, colors.tint && { to: colors.tint, strength: 0.5 });

  // Veins: roughly evenly spaced along the midrib, never quite matching
  // side to side, and two more fanning into the lobes.
  const count = 8;
  const veinsBySide = new Map<number, number[]>();
  for (const side of [-1, 1]) {
    const row: number[] = [];
    for (let k = 0; k < count; k++)
      row.push(0.19 + (k / (count - 1)) * 0.66 + (rng() - 0.5) * 0.045);
    veinsBySide.set(side, row);
  }
  ctx.save();
  tracePath(ctx, f, MONSTERA);
  ctx.clip();
  for (const target of [ctx, bump.ctx]) {
    const isBump = target === bump.ctx;
    target.strokeStyle = isBump ? '#5c5c5c' : rgb(colors.vein, 0.32);
    target.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (const t0 of veinsBySide.get(side) ?? []) {
        target.lineWidth = isBump ? 5 : 2.4;
        target.beginPath();
        for (let s = 0; s <= 1.0001; s += 0.1) {
          const [n, t] = monsteraVein(t0, s, side);
          if (s === 0) target.moveTo(f.x(n), f.y(t));
          else target.lineTo(f.x(n), f.y(t));
        }
        target.stroke();
      }
      target.beginPath();
      target.moveTo(f.x(0), f.y(MONSTERA_STALK));
      target.quadraticCurveTo(f.x(side * 0.4), f.y(0.1), f.x(side * 0.75), f.y(0.06));
      target.stroke();
    }
    midrib(
      target,
      f,
      MONSTERA_STALK - 0.02,
      0.98,
      isBump ? 14 : 8,
      2,
      isBump ? '#606060' : rgb(colors.vein, 0.65),
    );
  }
  ctx.restore();

  if (age === 'old') {
    margin(ctx, f, MONSTERA, [104, 72, 34], 14, 0.75);
    margin(ctx, f, MONSTERA, [70, 46, 22], 5, 0.9);
  } else {
    margin(ctx, f, MONSTERA, [20, 44, 22], 6, 0.35);
  }

  // Splits between neighbouring veins, wider at the margin, and holes by the
  // midrib. The whole blade is kept first: the cut-outs are rounded off below
  // and the colour under every edge must stay leaf, never the empty canvas.
  const blade = ctx.getImageData(0, 0, size, size);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (const side of [-1, 1]) {
    const veins = veinsBySide.get(side) ?? [];
    const gaps: number[] = [];
    for (let k = 0; k < veins.length - 1; k++) gaps.push(k);
    gaps.sort(() => rng() - 0.5);
    const cut = new Set(gaps.slice(0, Math.min(splits, gaps.length)));
    for (let k = 0; k < veins.length - 1; k++) {
      const t0 = ((veins[k] ?? 0) + (veins[k + 1] ?? 0)) / 2;
      if (cut.has(k)) {
        // Some splits run nearly to the midrib, some barely start.
        const s0 = 0.12 + rng() * 0.36;
        const wide = 10 + rng() * 12;
        const left: [number, number][] = [];
        const right: [number, number][] = [];
        for (let i = 0; i <= 12; i++) {
          const s = s0 + ((1.02 - s0) * i) / 12;
          const [n, t] = monsteraVein(t0, s, side);
          const [n2, t2] = monsteraVein(t0, s + 0.01, side);
          const px = f.x(n);
          const py = f.y(t);
          const dx = f.x(n2) - px;
          const dy = f.y(t2) - py;
          const len = Math.hypot(dx, dy) || 1;
          const half = 2.6 + wide * Math.pow(i / 12, 1.5);
          left.push([px - (dy / len) * half, py + (dx / len) * half]);
          right.push([px + (dy / len) * half, py - (dx / len) * half]);
        }
        ctx.beginPath();
        left.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        for (let i = right.length - 1; i >= 0; i--) {
          const point = right[i];
          if (point) ctx.lineTo(point[0], point[1]);
        }
        ctx.closePath();
        ctx.fill();
      }
      if (holes && k > 0 && k < veins.length - 2 && rng() > 0.25) {
        const s = 0.13 + rng() * 0.12;
        const [n, t] = monsteraVein(t0, s, side);
        const [n2, t2] = monsteraVein(t0, s + 0.05, side);
        ctx.beginPath();
        ctx.ellipse(
          f.x(n),
          f.y(t),
          12 + rng() * 13,
          3.5 + rng() * 3.5,
          Math.atan2(f.y(t2) - f.y(t), f.x(n2) - f.x(n)),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
  ctx.restore();
  roundCutouts(ctx, blade, age === 'old' ? [92, 70, 34] : [22, 46, 24]);
  return finish(color, bump);
}

/** Box-blurs a single-channel field in place, `radius` pixels each way, rows then columns. */
function blurField(field: Float32Array, size: number, radius: number): void {
  const line = new Float32Array(size);
  for (const vertical of [false, true]) {
    for (let a = 0; a < size; a++) {
      const at = (b: number) => (vertical ? b * size + a : a * size + b);
      let sum = 0;
      for (let b = -radius; b <= radius; b++)
        sum += field[at(Math.min(size - 1, Math.max(0, b)))] ?? 0;
      for (let b = 0; b < size; b++) {
        line[b] = sum / (radius * 2 + 1);
        sum +=
          (field[at(Math.min(size - 1, b + radius + 1))] ?? 0) -
          (field[at(Math.max(0, b - radius))] ?? 0);
      }
      for (let b = 0; b < size; b++) field[at(b)] = line[b] ?? 0;
    }
  }
}

/**
 * Rounds the cut-outs off and pads the colour past every edge. Splits cut
 * with straight lines leave square-cornered segments like comb teeth; a real
 * leaf tears and grows into rounded lobes and slits. Blurring the alpha and
 * cutting it again at half rounds every corner. The colour under the new
 * alpha comes from the uncut blade, and outside the blade from `pad`, so
 * filtering at the edge blends towards leaf, never towards the black (or
 * white) of an empty canvas. The last few pixels in from an edge darken a
 * little, as a leaf's margin does.
 */
function roundCutouts(ctx: CanvasRenderingContext2D, blade: ImageData, pad: Rgb): void {
  const size = blade.width;
  const cut = ctx.getImageData(0, 0, size, size);
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) field[i] = (cut.data[i * 4 + 3] ?? 0) / 255;
  blurField(field, size, 3);
  blurField(field, size, 2);
  const out = ctx.createImageData(size, size);
  for (let i = 0; i < field.length; i++) {
    const v = field[i] ?? 0;
    const inside = (blade.data[i * 4 + 3] ?? 0) > 0;
    const rim = 1 - 0.28 * (1 - Math.min(1, Math.max(0, (v - 0.5) / 0.22)));
    for (let c = 0; c < 3; c++)
      out.data[i * 4 + c] = (inside ? (blade.data[i * 4 + c] ?? 0) : (pad[c] ?? 0)) * rim;
    out.data[i * 4 + 3] = Math.min(1, Math.max(0, (v - 0.42) / 0.16)) * 255;
  }
  ctx.putImageData(out, 0, 0);
}

// ------------------------------------------------------------- Snake plant

const SNAKE: Outline = {
  start: [0.42, 0],
  curves: [
    [0.8, 0.14, 1.0, 0.45, 0.88, 0.72],
    [0.72, 0.9, 0.18, 0.975, 0, 1],
  ],
};

/**
 * Snake plant (Dracaena trifasciata 'Laurentii') leaf: deep green crossed by
 * jagged grey-green bands, with butter-yellow margins and a dry tip.
 */
export function snakeLeafTextures(seed: number): LeafTextures {
  const w = 128;
  const h = 512;
  const f = frame(w, h);
  const rng = createRng(seed);
  const color = createCanvas(w, h);
  const bump = bumpCanvas(w, h);
  const { ctx } = color;

  tracePath(ctx, f, SNAKE);
  ctx.fillStyle = rgb([38, 66, 38]);
  ctx.fill();
  ctx.save();
  tracePath(ctx, f, SNAKE);
  ctx.clip();
  // Tiger bands: zigzags across the blade, pale and dark in turn.
  let t = 0.02;
  let pale = true;
  while (t < 0.97) {
    const thick = 0.004 + rng() * 0.01;
    ctx.fillStyle = pale
      ? rgb([150, 170, 132], 0.35 + rng() * 0.35)
      : rgb([20, 38, 22], 0.4 + rng() * 0.3);
    ctx.beginPath();
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const n = -1.1 + (2.2 * i) / steps;
      const jag = (i % 2 === 0 ? 1 : -1) * (0.004 + rng() * 0.008);
      const y = f.y(t + jag + Math.sin(n * 2 + t * 30) * 0.004);
      if (i === 0) ctx.moveTo(f.x(n), y);
      else ctx.lineTo(f.x(n), y);
    }
    for (let i = steps; i >= 0; i--) {
      const n = -1.1 + (2.2 * i) / steps;
      const jag = (i % 2 === 0 ? 1 : -1) * (0.003 + rng() * 0.006);
      ctx.lineTo(f.x(n), f.y(t + thick + jag));
    }
    ctx.closePath();
    ctx.fill();
    t += thick + 0.008 + rng() * 0.02;
    pale = !pale;
  }
  // Fine lengthwise striations.
  for (let i = 0; i < 10; i++) {
    const n = -0.8 + i * 0.18 + (rng() - 0.5) * 0.05;
    ctx.strokeStyle = rgb([18, 34, 20], 0.12);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(f.x(n * 0.5), f.y(0));
    ctx.lineTo(f.x(n), f.y(0.5));
    ctx.lineTo(f.x(n * 0.1), f.y(1));
    ctx.stroke();
  }
  ctx.restore();
  mottle(ctx, w, h, seed * 7 + 3, 0.25);
  margin(ctx, f, SNAKE, [214, 196, 98], 11, 0.95);
  margin(ctx, f, SNAKE, [150, 156, 70], 15, 0.25);

  // Dry papery tip.
  ctx.save();
  tracePath(ctx, f, SNAKE);
  ctx.clip();
  const tip = ctx.createLinearGradient(0, f.y(1), 0, f.y(0.95));
  tip.addColorStop(0, rgb([140, 112, 70], 1));
  tip.addColorStop(1, rgb([140, 112, 70], 0));
  ctx.fillStyle = tip;
  ctx.fillRect(0, 0, w, f.y(0.95));
  ctx.restore();

  // A raised ridge either side of the channel.
  bump.ctx.strokeStyle = '#949494';
  bump.ctx.lineWidth = 6;
  for (const side of [-1, 1]) {
    bump.ctx.beginPath();
    bump.ctx.moveTo(f.x(side * 0.5), f.y(0));
    bump.ctx.lineTo(f.x(side * 0.55), f.y(0.6));
    bump.ctx.lineTo(f.x(0), f.y(1));
    bump.ctx.stroke();
  }
  return finish(color, bump);
}

// ------------------------------------------------------------------ Pothos

const POTHOS: Outline = {
  start: [0, 0.1],
  curves: [
    [0.14, 0.0, 0.6, -0.01, 0.86, 0.18],
    [1.02, 0.32, 0.86, 0.6, 0.52, 0.8],
    [0.28, 0.92, 0.08, 0.96, 0, 1],
  ],
};

/** Where on the canvas the pothos stalk meets the blade. */
export const POTHOS_STALK = 0.1;

/**
 * Golden pothos leaf: glossy heart shape in mid green, streaked with
 * cream-yellow along its veins. Old leaves turn all yellow.
 */
export function pothosLeafTextures(seed: number, age: LeafAge): LeafTextures {
  const size = 256;
  const f = frame(size, size);
  const rng = createRng(seed);
  const color = createCanvas(size);
  const bump = bumpCanvas(size, size);
  const { ctx } = color;
  const base: Rgb =
    age === 'old' ? [200, 178, 70] : age === 'young' ? [92, 146, 58] : [56, 108, 46];

  tracePath(ctx, f, POTHOS);
  ctx.fillStyle = rgb(base);
  ctx.fill();
  mottle(ctx, size, size, seed * 11 + 5, 0.2);

  ctx.save();
  tracePath(ctx, f, POTHOS);
  ctx.clip();
  // Golden streaks following the lateral veins.
  const streaks = age === 'old' ? 0 : 6 + Math.floor(rng() * 10);
  for (let i = 0; i < streaks; i++) {
    const side = rng() > 0.5 ? 1 : -1;
    const t0 = 0.15 + rng() * 0.7;
    const reach = 0.3 + rng() * 0.7;
    ctx.strokeStyle = rgb([226, 216, 132], 0.35 + rng() * 0.5);
    ctx.lineWidth = 1 + rng() * 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.x(side * (0.03 + rng() * 0.1)), f.y(t0));
    ctx.quadraticCurveTo(
      f.x(side * reach * 0.5),
      f.y(t0 + 0.05),
      f.x(side * reach),
      f.y(t0 + 0.1 + rng() * 0.1),
    );
    ctx.stroke();
  }
  for (const target of [ctx, bump.ctx]) {
    const isBump = target === bump.ctx;
    target.strokeStyle = isBump ? '#666666' : rgb([180, 200, 120], 0.35);
    target.lineWidth = isBump ? 3 : 1.4;
    for (const side of [-1, 1]) {
      for (const t0 of [0.2, 0.36, 0.52, 0.68]) {
        target.beginPath();
        target.moveTo(f.x(0), f.y(t0));
        target.quadraticCurveTo(f.x(side * 0.45), f.y(t0 + 0.06), f.x(side * 0.8), f.y(t0 + 0.2));
        target.stroke();
      }
    }
    midrib(
      target,
      f,
      POTHOS_STALK,
      0.97,
      isBump ? 7 : 4,
      1,
      isBump ? '#626262' : rgb([200, 214, 140], 0.7),
    );
  }
  ctx.restore();
  if (age === 'old') margin(ctx, f, POTHOS, [120, 84, 36], 8, 0.8);
  else margin(ctx, f, POTHOS, [30, 60, 28], 4, 0.4);
  return finish(color, bump);
}

// ------------------------------------------------------- Soil and pottery

/** Potting mix: dark crumbly soil with flecks of perlite and bark. */
export function soilTexture(seed: number): Texture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  const field = fbm(size, { cellsX: 12, octaves: 4, seed });
  const image = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = field[i] ?? 0.5;
    image.data[i * 4] = 30 + v * 40;
    image.data[i * 4 + 1] = 21 + v * 28;
    image.data[i * 4 + 2] = 15 + v * 18;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const rng = createRng(seed + 1);
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = rgb([14, 10, 8], 0.5);
    ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 3, 2 + rng() * 3);
  }
  for (let i = 0; i < 40; i++) {
    ctx.save();
    ctx.translate(rng() * size, rng() * size);
    ctx.rotate(rng() * Math.PI);
    ctx.fillStyle = rgb([92 + rng() * 30, 60 + rng() * 20, 36], 0.9);
    ctx.fillRect(-4, -2, 5 + rng() * 6, 2 + rng() * 3);
    ctx.restore();
  }
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rgb([226, 222, 212], 0.85);
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, 0.8 + rng() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  return canvasTexture(canvas);
}

/**
 * Pottery surface wrapped round a lathe: base colour with a drifting tone,
 * faint throwing rings, and dark speckles (stoneware) or pale mineral bloom
 * (terracotta).
 */
export function potteryTexture(base: Rgb, seed: number, kind: 'stoneware' | 'terracotta'): Texture {
  const size = 256;
  const { canvas, ctx } = createCanvas(size);
  const field = fbm(size, { cellsX: 4, octaves: 4, seed });
  const image = ctx.createImageData(size, size);
  const spread = kind === 'terracotta' ? 0.22 : 0.08;
  for (let i = 0; i < size * size; i++) {
    const shade = 1 + ((field[i] ?? 0.5) - 0.5) * spread * 2;
    image.data[i * 4] = base[0] * shade;
    image.data[i * 4 + 1] = base[1] * shade;
    image.data[i * 4 + 2] = base[2] * shade;
    image.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  const rng = createRng(seed + 3);
  for (let y = 0; y < size; y += 3 + rng() * 5) {
    ctx.fillStyle = rgb([0, 0, 0], 0.03 + rng() * 0.04);
    ctx.fillRect(0, y, size, 1);
  }
  if (kind === 'stoneware') {
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = rgb([60, 50, 40], 0.3 + rng() * 0.5);
      ctx.fillRect(rng() * size, rng() * size, 1 + rng(), 1 + rng());
    }
  } else {
    for (let i = 0; i < 26; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 6 + rng() * 18;
      const bloom = ctx.createRadialGradient(x, y, 0, x, y, r);
      bloom.addColorStop(0, rgb([226, 214, 196], 0.22));
      bloom.addColorStop(1, rgb([226, 214, 196], 0));
      ctx.fillStyle = bloom;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  return canvasTexture(canvas);
}
