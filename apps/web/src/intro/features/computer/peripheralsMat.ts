import {
  CatmullRomCurve3,
  Group,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas, normalTexture } from '@/intro/shared/textures/canvas';
import { fbm } from '@/intro/shared/textures/noise';

import { extrude, plateShape } from './shapes';

/** A cloth desk mat, in metres: 860 x 360 x 3 mm with rounded corners. */
export const MAT = { width: 0.86, depth: 0.36, thickness: 0.003, corner: 0.012 };

/** One repeat of the weave, in metres: eight threads each way at half a millimetre. */
const WEAVE_TILE = 0.004;

/**
 * Plain-weave relief: threads alternately over and under, each one rounded
 * across its width and dipping where it ducks under its neighbour.
 */
function weaveNormal() {
  const size = 128;
  const threads = 8;
  const pitch = size / threads;
  const fibre = fbm(size, { cellsX: 32, octaves: 2, seed: 9 });
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / pitch;
      const v = y / pitch;
      const fu = u - Math.floor(u);
      const fv = v - Math.floor(v);
      const warpOver = (Math.floor(u) + Math.floor(v)) % 2 === 0;
      // Round across the thread, and arched along it between the crossings.
      const across = warpOver ? Math.sin(Math.PI * fu) : Math.sin(Math.PI * fv);
      const along = warpOver ? Math.sin(Math.PI * fv) : Math.sin(Math.PI * fu);
      const i = y * size + x;
      height[i] = Math.sqrt(across) * (0.55 + 0.45 * along) + (fibre[i] ?? 0) * 0.15;
    }
  }
  const repeat = new Vector2(MAT.width / WEAVE_TILE, MAT.depth / WEAVE_TILE);
  return normalTexture(height, size, 1.1, { repeat: [repeat.x, repeat.y] });
}

/**
 * The cloth's colour: an even charcoal with soft, low-contrast mottling from
 * the dye and a faint polish where the palm and the mouse rest. No specks,
 * which read as grit.
 */
function clothColor() {
  const width = 512;
  const height = Math.round((width * MAT.depth) / MAT.width);
  const size = 256;
  const mottle = fbm(size, { cellsX: 6, octaves: 3, seed: 31 });
  const { canvas, ctx } = createCanvas(width, height);
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const m = (mottle[(y % size) * size + (x % size)] ?? 0.5) - 0.5;
      const i = (y * width + x) * 4;
      image.data[i] = 41 + m * 6;
      image.data[i + 1] = 42 + m * 6;
      image.data[i + 2] = 46 + m * 6;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const wear = ctx.createRadialGradient(
    width * 0.67,
    height * 0.55,
    0,
    width * 0.67,
    height * 0.55,
    70,
  );
  wear.addColorStop(0, 'rgba(255,255,255,0.03)');
  wear.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, width, height);
  return canvasTexture(canvas);
}

/** Overlocked binding: fine slanted stitches of thread, one every 1.4 mm. */
function stitchTexture(length: number) {
  const { canvas, ctx } = createCanvas(64, 64);
  ctx.fillStyle = '#26272b';
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = '#34363b';
  ctx.lineWidth = 9;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64 - 16, 0);
    ctx.lineTo(i * 64 + 48, 64);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 64 + 4, 0);
    ctx.lineTo(i * 64 + 68, 64);
    ctx.stroke();
  }
  return canvasTexture(canvas, { repeat: [length / 0.0014, 4] });
}

/** Points round the mat's rounded outline, inset by `inset`, at height `y`. */
function outline(inset: number, y: number): Vector3[] {
  const hw = MAT.width / 2 - inset;
  const hd = MAT.depth / 2 - inset;
  const r = MAT.corner - inset;
  const corners: [number, number, number][] = [
    [hw - r, hd - r, 0],
    [-(hw - r), hd - r, Math.PI / 2],
    [-(hw - r), -(hd - r), Math.PI],
    [hw - r, -(hd - r), Math.PI * 1.5],
  ];
  const points: Vector3[] = [];
  for (const [cx, cz, start] of corners) {
    for (let i = 0; i <= 6; i++) {
      const a = start + (i / 6) * (Math.PI / 2);
      points.push(new Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r));
    }
  }
  return points;
}

/**
 * The mat: woven charcoal cloth on a rubber base, 3 mm thick, with a stitched
 * binding rolled over its edge. Its top is at y = MAT.thickness.
 */
export function buildDeskMat() {
  const group = new Group();
  const cloth = new MeshPhysicalMaterial({
    map: clothColor(),
    normalMap: weaveNormal(),
    normalScale: new Vector2(0.35, 0.35),
    roughness: 0.94,
    sheen: 0.6,
    sheenRoughness: 0.55,
    sheenColor: '#5a5c63',
  });
  const rubber = new MeshStandardMaterial({ color: '#1c1c1f', roughness: 0.85 });
  const slab = extrude(plateShape(MAT.width, MAT.depth, MAT.corner), MAT.thickness)
    .rotateX(-Math.PI / 2)
    .translate(0, MAT.thickness / 2, 0);
  // Map the top so the colour spans the mat once and the weave tiles across it.
  const position = slab.getAttribute('position');
  const uv = slab.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, position.getX(i) / MAT.width + 0.5, 0.5 - position.getZ(i) / MAT.depth);
  }
  group.add(makeMesh(slab, [cloth, rubber], { castShadow: false }));

  // Binding: a thread-wrapped bead rolled over the edge, sitting proud of the cloth.
  const bead = 0.0017;
  const path = new CatmullRomCurve3(outline(bead * 0.7, MAT.thickness - bead * 0.35), true);
  const length = path.getLength();
  group.add(
    makeMesh(
      new TubeGeometry(path, 1400, bead, 8, true),
      new MeshPhysicalMaterial({
        map: stitchTexture(length),
        roughness: 0.9,
        sheen: 0.5,
        sheenRoughness: 0.5,
        sheenColor: '#5a5c63',
      }),
      { castShadow: false },
    ),
  );
  return group;
}
