import {
  BufferAttribute,
  type BufferGeometry,
  IcosahedronGeometry,
  MeshStandardMaterial,
  Vector3,
} from 'three';

import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

function randomDirection(rng: () => number): Vector3 {
  return new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
}

/**
 * Texture coordinates for a crumpled ball: each triangle is projected flat
 * along the axis it faces most, so the print runs in a different direction
 * on each panel, the way scraps of a page show between the creases, with
 * none of a sphere's pinched poles. 1 unit of the ball spans `scale` of the
 * texture, and `offset` picks which part of the page it was.
 */
function panelUvs(geometry: BufferGeometry, scale: number, offset: [number, number]): void {
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1);
    c.fromBufferAttribute(position, i + 2);
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(normal.x);
    const ay = Math.abs(normal.y);
    const az = Math.abs(normal.z);
    for (let k = 0; k < 3; k++) {
      const p = [a, b, c][k] ?? a;
      const [u, v] = ax >= ay && ax >= az ? [p.z, p.y] : ay >= az ? [p.x, p.z] : [p.x, p.y];
      uv[(i + k) * 2] = offset[0] + u * scale;
      uv[(i + k) * 2 + 1] = offset[1] + v * scale;
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}

/**
 * A ball of screwed-up paper, about one unit across. Crushing a sheet leaves
 * a lumpy polyhedron of flat panels meeting at sharp ridges, so the shape
 * starts as the hull of a few random planes, then is creased along random
 * lines (some pressed in, some standing out) and pushed in at a thumb dent
 * or two.
 */
export function crumpledPaper(seed: number, detail = 12): BufferGeometry {
  const rng = createRng(seed);
  const geometry = new IcosahedronGeometry(1, detail);
  const planes = Array.from({ length: 12 + Math.floor(rng() * 8) }, () => ({
    normal: randomDirection(rng),
    distance: 0.78 + rng() * 0.2,
  }));
  const creases = Array.from({ length: 30 }, () => ({
    normal: randomDirection(rng),
    offset: (rng() - 0.5) * 0.9,
    width: 0.1 + rng() * 0.2,
    depth: (rng() < 0.7 ? 1 : -0.6) * (0.03 + rng() * 0.05),
  }));
  const dents = Array.from({ length: 1 + Math.floor(rng() * 3) }, () => ({
    normal: randomDirection(rng),
    depth: 0.08 + rng() * 0.12,
  }));
  const squash = new Vector3(1, 0.82 + rng() * 0.18, 0.9 + rng() * 0.15);

  const position = geometry.getAttribute('position');
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).normalize();
    let radius = 1.1;
    for (const plane of planes) {
      const facing = point.dot(plane.normal);
      if (facing > 0.05) radius = Math.min(radius, plane.distance / facing);
    }
    for (const crease of creases) {
      // A V across the crease line: a sharp fold with flat flanks.
      const across = Math.abs(point.dot(crease.normal) - crease.offset) / crease.width;
      if (across < 1) radius -= crease.depth * (1 - across);
    }
    for (const dent of dents) {
      const facing = point.dot(dent.normal);
      if (facing > 0.75) radius -= dent.depth * ((facing - 0.75) / 0.25) ** 2;
    }
    point.multiplyScalar(radius * 0.5).multiply(squash);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  panelUvs(geometry, 0.3, [0.1 + rng() * 0.6, 0.1 + rng() * 0.6]);
  // Normals smoothed across each panel but not over a fold: flat-shading
  // every triangle would read as a low-poly rock, smoothing everything as clay.
  return toCreasedNormals(geometry, 0.35);
}

export type PaperKind = 'plain' | 'printed' | 'ruled';

/**
 * A patch of the sheet before it was screwed up: a printed page, a ruled
 * notebook page with jottings, or plain paper. Crumpled, only scraps of the
 * text or rules show between the creases, which is what sells it as paper.
 */
function paperTexture(kind: PaperKind, seed: number) {
  const width = 512;
  const height = 512;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(seed);
  ctx.fillStyle = kind === 'ruled' ? '#efe9d8' : '#f1f0eb';
  ctx.fillRect(0, 0, width, height);
  // Fibre and handling grime.
  for (let i = 0; i < 3000; i++) {
    ctx.fillStyle = `rgba(110,100,85,${rng() * 0.06})`;
    ctx.fillRect(rng() * width, rng() * height, 1 + rng() * 3, 1 + rng() * 3);
  }
  if (kind === 'printed') {
    // Lines of body text: runs of grey word blocks, ragged right, with gaps
    // between paragraphs.
    const lineHeight = 9;
    for (let y = 6; y < height - 4; y += lineHeight) {
      if (rng() < 0.12) continue;
      let x = 4 + rng() * 8;
      const end = width - 4 - rng() * 60;
      while (x < end) {
        const word = 5 + rng() * 22;
        ctx.fillStyle = `rgba(45,45,50,${0.22 + rng() * 0.18})`;
        ctx.fillRect(x, y, Math.min(word, end - x), 2.2);
        x += word + 3 + rng() * 2;
      }
    }
  } else if (kind === 'ruled') {
    ctx.fillStyle = 'rgba(95,135,190,0.45)';
    for (let y = 8; y < height; y += 11) ctx.fillRect(0, y, width, 1.2);
    ctx.fillStyle = 'rgba(200,90,90,0.45)';
    ctx.fillRect(width * 0.3, 0, 1.4, height);
    // Pencil and biro jottings across a few of the rules.
    ctx.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const y = 8 + Math.floor(rng() * 44) * 11 - 2;
      let x = width * 0.3 + 6 + rng() * 200;
      ctx.strokeStyle = rng() < 0.6 ? 'rgba(30,45,110,0.55)' : 'rgba(70,70,75,0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const length = 30 + rng() * 120;
      for (let step = 0; step < length; step += 3) {
        x += 3;
        ctx.lineTo(x, y - Math.abs(Math.sin(step * 0.9 + rng())) * 4);
      }
      ctx.stroke();
    }
  }
  return canvasTexture(canvas);
}

/**
 * Matte paper in three kinds, a step below the white of the walls'
 * highlights, and only faintly reflective, like the printout on the desk.
 */
export function paperMaterials(): Record<PaperKind, MeshStandardMaterial> {
  const make = (kind: PaperKind, seed: number) =>
    new MeshStandardMaterial({
      map: paperTexture(kind, seed),
      color: '#e2dfd8',
      roughness: 0.92,
      envMapIntensity: 0.45,
    });
  return { plain: make('plain', 3), printed: make('printed', 5), ruled: make('ruled', 7) };
}
