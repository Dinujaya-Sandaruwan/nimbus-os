import {
  BoxGeometry,
  type BufferGeometry,
  MathUtils,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  type Texture,
  Vector3,
} from 'three';

import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { fbm } from '@/intro/shared/textures/noise';

/** Moves a box's grid lines out towards its edges, so a rounded edge gets enough of them. */
function bunch(u: number): number {
  const a = Math.abs(u);
  return Math.sign(u) * MathUtils.lerp(a, 1 - (1 - a) ** 2, 0.55);
}

/**
 * Gives coincident vertices on the seams between a box's faces one shared
 * normal, so a rounded edge shades smoothly instead of showing a crease.
 */
function smoothSeams(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const sums = new Map<string, Vector3>();
  const key = (i: number) =>
    `${Math.round(position.getX(i) * 2e4)},${Math.round(position.getY(i) * 2e4)},${Math.round(position.getZ(i) * 2e4)}`;
  for (let i = 0; i < position.count; i++) {
    const k = key(i);
    const sum = sums.get(k) ?? new Vector3();
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
    sums.set(k, sum);
  }
  const n = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const sum = sums.get(key(i));
    if (!sum) continue;
    n.copy(sum).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
}

/**
 * Moves a point on (or beyond) a box of half size `half` onto the box rounded
 * by `radius`, pushed out a further `offset`: how softBox rounds its corners,
 * shared so trim can sit exactly on a padded part.
 */
export function roundOnto(p: Vector3, half: Vector3, radius: number, offset = 0): Vector3 {
  const inner = new Vector3(
    MathUtils.clamp(p.x, radius - half.x, half.x - radius),
    MathUtils.clamp(p.y, radius - half.y, half.y - radius),
    MathUtils.clamp(p.z, radius - half.z, half.z - radius),
  );
  const out = p.clone().sub(inner);
  if (out.lengthSq() < 1e-12) out.set(0, 1, 0);
  return p.copy(inner).addScaledVector(out.normalize(), radius + offset);
}

/**
 * A finely divided box with rounded edges, then bent by `deform`: the base
 * of every padded part of the chair. Faces keep a box's six material groups
 * (+x, -x, +y, -y, +z, -z) and its UVs, so a panel texture lands on one face.
 */
export function softBox(
  width: number,
  height: number,
  depth: number,
  radius: number,
  segments: [number, number, number],
  deform?: (p: Vector3) => void,
): BufferGeometry {
  const geometry = new BoxGeometry(width, height, depth, ...segments);
  const position = geometry.getAttribute('position');
  const half = new Vector3(width / 2, height / 2, depth / 2);
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    p.set(bunch(p.x / half.x) * half.x, bunch(p.y / half.y) * half.y, bunch(p.z / half.z) * half.z);
    roundOnto(p, half, radius);
    deform?.(p);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  smoothSeams(geometry);
  return geometry;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const SIZE = 512;
/** Black leatherette, lifted to a real black hide's albedo (about 0.04) so it shades instead of reading as a hole. */
const BLACK = '#3a3a3e';
const SHELL = '#36363a';
const RED = '#6a1820';
const THREAD = '#7a2a30';

/** A seam: a pressed-in line in the height field and a row of stitches either side in colour. */
function seam(
  color: CanvasRenderingContext2D,
  height: CanvasRenderingContext2D,
  from: [number, number],
  to: [number, number],
) {
  height.strokeStyle = '#000';
  height.lineWidth = 5;
  height.beginPath();
  height.moveTo(...from);
  height.lineTo(...to);
  height.stroke();

  color.strokeStyle = '#0c0c0e';
  color.lineWidth = 2.5;
  color.beginPath();
  color.moveTo(...from);
  color.lineTo(...to);
  color.stroke();
  // Stitches a few pixels out on each side, as a double-needle seam.
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const length = Math.hypot(dx, dy);
  const nx = (-dy / length) * 4.5;
  const ny = (dx / length) * 4.5;
  color.strokeStyle = THREAD;
  color.lineWidth = 1.3;
  color.setLineDash([3, 2.5]);
  for (const side of [-1, 1]) {
    color.beginPath();
    color.moveTo(from[0] + nx * side, from[1] + ny * side);
    color.lineTo(to[0] + nx * side, to[1] + ny * side);
    color.stroke();
  }
  color.setLineDash([]);
}

/** A padded quilt cell: brighter (higher) in the middle, falling off to its seams. */
function puff(height: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const g = height.createRadialGradient(
    x + w / 2,
    y + h / 2,
    0,
    x + w / 2,
    y + h / 2,
    Math.max(w, h) * 0.6,
  );
  g.addColorStop(0, '#fff');
  g.addColorStop(1, '#9a9a9a');
  height.fillStyle = g;
  height.fillRect(x, y, w, h);
}

interface PanelMaps {
  map: Texture;
  normalMap: Texture;
}

/** Colour and relief of one upholstered face, drawn by `draw` on a 512 square. */
function panel(
  seed: number,
  draw: (color: CanvasRenderingContext2D, height: CanvasRenderingContext2D) => void,
): PanelMaps {
  const color = createCanvas(SIZE);
  const height = createCanvas(SIZE);
  color.ctx.fillStyle = BLACK;
  color.ctx.fillRect(0, 0, SIZE, SIZE);
  height.ctx.fillStyle = '#d0d0d0';
  height.ctx.fillRect(0, 0, SIZE, SIZE);
  draw(color.ctx, height.ctx);

  // Soften the drawn relief, then add the leatherette's fine grain.
  const blurred = createCanvas(SIZE);
  blurred.ctx.filter = 'blur(2.5px)';
  blurred.ctx.drawImage(height.canvas, 0, 0);
  const pixels = blurred.ctx.getImageData(0, 0, SIZE, SIZE).data;
  const grain = fbm(SIZE, { cellsX: 220, octaves: 2, seed });
  const field = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < field.length; i++)
    field[i] = (pixels[i * 4] ?? 0) / 255 + ((grain[i] ?? 0) - 0.5) * 0.07;
  return { map: canvasTexture(color.canvas), normalMap: normalTexture(field, SIZE, 2.2) };
}

/** The seat's top: black quilted centre, oxblood bolsters, contrast stitching. */
export function seatPanel(): PanelMaps {
  return panel(31, (color, height) => {
    color.fillStyle = RED;
    color.fillRect(0, 0, SIZE * 0.22, SIZE);
    color.fillRect(SIZE * 0.78, 0, SIZE * 0.22, SIZE);
    const x0 = SIZE * 0.22;
    const x1 = SIZE * 0.78;
    const rows = 6;
    for (let r = 0; r < rows; r++) {
      const y = SIZE * (0.1 + (r * 0.75) / rows);
      puff(height, x0, y, x1 - x0, (SIZE * 0.75) / rows);
    }
    for (const x of [x0, x1]) seam(color, height, [x, 0], [x, SIZE]);
    for (let r = 0; r <= rows; r++) {
      const y = SIZE * (0.1 + (r * 0.75) / rows);
      seam(color, height, [x0, y], [x1, y]);
    }
  });
}

/** The backrest's front: oxblood wings, quilted lumbar to shoulders, harness slots. */
export function backPanel(): PanelMaps {
  return panel(47, (color, height) => {
    color.fillStyle = RED;
    color.fillRect(0, SIZE * 0.17, SIZE * 0.2, SIZE);
    color.fillRect(SIZE * 0.8, SIZE * 0.17, SIZE * 0.2, SIZE);
    const x0 = SIZE * 0.2;
    const x1 = SIZE * 0.8;
    const top = SIZE * 0.3;
    const rows = 8;
    const rowH = (SIZE * 0.62) / rows;
    for (let r = 0; r < rows; r++) puff(height, x0, top + r * rowH, x1 - x0, rowH);
    // Perforated centre: staggered rows of punched holes for breathing.
    color.fillStyle = '#19191c';
    for (let row = 0, y = top + 5; y < top + rows * rowH - 4; row++, y += 7) {
      for (let x = x0 + 7 + (row % 2) * 3.5; x < x1 - 5; x += 7) {
        color.beginPath();
        color.arc(x, y, 1.15, 0, Math.PI * 2);
        color.fill();
      }
    }
    for (const x of [x0, x1]) seam(color, height, [x, SIZE * 0.17], [x, SIZE]);
    for (let r = 0; r <= rows; r++) seam(color, height, [x0, top + r * rowH], [x1, top + r * rowH]);
    // The head section, stitched off from the shoulders.
    seam(color, height, [0, SIZE * 0.17], [SIZE, SIZE * 0.17]);
    // Harness slots: a stitched opening with a dark gap.
    for (const u of [0.32, 0.68]) {
      for (const ctx of [color, height]) {
        ctx.fillStyle = '#050506';
        ctx.beginPath();
        ctx.ellipse(SIZE * u, SIZE * 0.215, SIZE * 0.05, SIZE * 0.016, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      color.strokeStyle = THREAD;
      color.lineWidth = 1.4;
      color.setLineDash([4, 3]);
      color.beginPath();
      color.ellipse(SIZE * u, SIZE * 0.215, SIZE * 0.062, SIZE * 0.026, 0, 0, Math.PI * 2);
      color.stroke();
      color.setLineDash([]);
    }
  });
}

/**
 * The backrest's rear: a stitched shell panel set a little in from the
 * edge (the piping cord itself is modelled), split into a centre and two
 * side panels by double-needle seams, the head stitched off as on the front
 * and a small debossed diamond between the shoulders. Symmetric, because a
 * box's rear face is mirrored in u.
 */
export function rearPanel(): PanelMaps {
  return panel(53, (color, height) => {
    // The shell panel, sunk a touch below the rolled border round it.
    const x0 = SIZE * 0.1;
    const x1 = SIZE * 0.9;
    const y0 = SIZE * 0.07;
    const y1 = SIZE * 0.95;
    height.fillStyle = '#b4b4b4';
    height.fillRect(x0, y0, x1 - x0, y1 - y0);
    color.fillStyle = SHELL;
    color.fillRect(x0, y0, x1 - x0, y1 - y0);
    seam(color, height, [x0, y0], [x1, y0]);
    seam(color, height, [x1, y0], [x1, y1]);
    seam(color, height, [x1, y1], [x0, y1]);
    seam(color, height, [x0, y1], [x0, y0]);
    seam(color, height, [x0, SIZE * 0.17], [x1, SIZE * 0.17]);
    // Side panels, each padded a little proud of the centre.
    for (const [a, b] of [
      [x0, SIZE * 0.33],
      [SIZE * 0.67, x1],
    ] as const) {
      const g = height.createLinearGradient(a, 0, b, 0);
      g.addColorStop(0, '#b4b4b4');
      g.addColorStop(0.5, '#c6c6c6');
      g.addColorStop(1, '#b4b4b4');
      height.fillStyle = g;
      height.fillRect(a, SIZE * 0.17, b - a, y1 - SIZE * 0.17);
    }
    for (const x of [SIZE * 0.33, SIZE * 0.67]) seam(color, height, [x, SIZE * 0.17], [x, y1]);

    // A small diamond, debossed into the centre panel and outlined in thread.
    const cx = SIZE / 2;
    const cy = SIZE * 0.3;
    const rx = SIZE * 0.038;
    const ry = SIZE * 0.027;
    const diamond = (ctx: CanvasRenderingContext2D, grow: number) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry - grow);
      ctx.lineTo(cx + rx + grow, cy);
      ctx.lineTo(cx, cy + ry + grow);
      ctx.lineTo(cx - rx - grow, cy);
      ctx.closePath();
    };
    height.fillStyle = '#a4a4a4';
    diamond(height, 0);
    height.fill();
    color.fillStyle = '#3a1418';
    diamond(color, -SIZE * 0.01);
    color.fill();
    color.strokeStyle = THREAD;
    color.lineWidth = 1.2;
    color.setLineDash([3, 3]);
    diamond(color, 0);
    color.stroke();
    color.setLineDash([]);
  });
}

/**
 * Leather's finish: a soft, broad sheen from a thin clear coat over a
 * satin base, so a padded curve picks up a highlight without looking wet.
 */
function leather(options: MeshPhysicalMaterialParameters): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    roughness: 0.5,
    clearcoat: 0.25,
    clearcoatRoughness: 0.42,
    ...options,
  });
}

/** Pebbled grain for plain leatherette faces, tiled. */
function grainNormal(seed: number, repeat: number): Texture {
  const size = 256;
  const grain = fbm(size, { cellsX: 64, octaves: 3, seed });
  return normalTexture(grain, size, 1.6, { repeat: [repeat, repeat] });
}

/** Plain leatherette for the sides and back: grain only. */
export function leatherette(): MeshPhysicalMaterial {
  return leather({ color: BLACK, normalMap: grainNormal(5, 6) });
}

/** Oxblood leatherette for the piping cords. */
export function pipingLeather(): MeshPhysicalMaterial {
  return leather({ color: RED, roughness: 0.46, normalMap: grainNormal(9, 2) });
}

/** Material for an upholstered face with its panel maps. */
export function upholstery(maps: PanelMaps): MeshPhysicalMaterial {
  return leather({ map: maps.map, normalMap: maps.normalMap });
}
