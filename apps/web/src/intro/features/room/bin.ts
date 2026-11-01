import {
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from 'three';

import { ROOM } from '@/intro/shared/layout';
import { contactShadow, makeMesh, place } from '@/intro/shared/render/meshes';
import { createCanvas, canvasTexture } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/**
 * A ball of screwed-up paper: a sphere dented along a handful of random
 * fold lines, so it shows the sharp creases and flat facets of real paper.
 */
function crumpledPaper(seed: number) {
  const rng = createRng(seed);
  const geometry = new IcosahedronGeometry(1, 3);
  const folds = Array.from({ length: 7 }, () => ({
    normal: new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
    frequency: 0.7 + rng() * 1.3,
    phase: rng(),
    depth: 0.08 + rng() * 0.1,
  }));
  const position = geometry.getAttribute('position');
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    let radius = 1;
    for (const fold of folds) {
      const wave = (point.dot(fold.normal) * fold.frequency + fold.phase) % 1;
      // A triangle wave: sharp ridges and valleys, flat between.
      radius -= fold.depth * Math.abs(((wave + 1) % 1) * 2 - 1);
    }
    point.multiplyScalar(radius + 0.3);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Wall of the bin: 30 cm tall, tapering from 26 cm across at the rim to 22 at the foot. */
const BIN = { height: 0.3, top: 0.13, foot: 0.11 } as const;

/**
 * Alpha for the perforated sheet: staggered round holes, with plain bands at
 * the rim and the foot where the sheet is folded, and a plain strip at the
 * back where its ends overlap and are spot-welded.
 */
function perforation() {
  const width = 1024;
  const height = 384;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#000';
  const pitch = 8;
  for (let row = 0; row * pitch < height; row++) {
    const y = row * pitch + pitch / 2;
    if (y < 26 || y > height - 38) continue;
    for (let col = 0; col * pitch < width; col++) {
      const x = col * pitch + (row % 2 ? pitch / 2 : 0);
      // u = 0.5 is the back of the cylinder, towards the wall.
      if (Math.abs(x - width / 2) < 9) continue;
      ctx.beginPath();
      ctx.arc(x, y, 2.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvasTexture(canvas, { color: false });
}

/**
 * Roughness for the powder coat: a faint orange-peel mottle, and the foot
 * band and rim rubbed a little glossier where feet and hands catch them.
 */
function powderCoat() {
  const width = 512;
  const height = 192;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(31);
  ctx.fillStyle = 'rgb(140,140,140)';
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 2500; i++) {
    const v = 120 + Math.round(rng() * 40);
    ctx.fillStyle = `rgba(${v},${v},${v},0.5)`;
    ctx.fillRect(rng() * width, rng() * height, 2 + rng() * 4, 2 + rng() * 4);
  }
  // Scuffs: short horizontal rubs on the foot band, mostly at the front.
  for (let i = 0; i < 14; i++) {
    const x = (rng() < 0.7 ? 0.8 + rng() * 0.4 : rng()) * width;
    ctx.fillStyle = `rgba(80,80,80,${0.3 + rng() * 0.4})`;
    ctx.fillRect(x % width, height - 4 - rng() * 14, 8 + rng() * 30, 1 + rng() * 2);
  }
  return canvasTexture(canvas, { color: false });
}

/**
 * The empty bin, standing on its foot at the origin: a sheet of perforated
 * steel rolled into a tapered tube, its top edge rolled over a wire, its
 * foot beaded, with a solid floor.
 */
function binShell(): Group {
  const group = new Group();
  // Satin black powder coat, like the tower's panels: a paint, so only
  // slightly metallic.
  const coat = { color: '#26272b', roughness: 0.55, metalness: 0.25 };
  const solid = new MeshStandardMaterial(coat);
  // The holes are blended rather than alpha-tested: as they shrink to under
  // a pixel the mipmaps average them into an even see-through grey instead
  // of a moire of holes popping in and out while the camera moves.
  const sheet = new MeshStandardMaterial({
    ...coat,
    roughnessMap: powderCoat(),
    roughness: 1,
    alphaMap: perforation(),
    transparent: true,
    side: DoubleSide,
  });
  group.add(
    place(
      makeMesh(new CylinderGeometry(BIN.top, BIN.foot, BIN.height, 64, 1, true), sheet),
      0,
      BIN.height / 2,
      0,
    ),
  );
  // Rolled rim: the sheet wrapped over a wire, standing proud of the wall
  // inside and out.
  group.add(
    place(
      makeMesh(new TorusGeometry(BIN.top + 0.0004, 0.0042, 10, 72).rotateX(Math.PI / 2), solid, {
        castShadow: false,
      }),
      0,
      BIN.height - 0.0012,
      0,
    ),
  );
  // Beaded foot and the floor of the bin, sitting a few millimetres up.
  group.add(
    place(
      makeMesh(new TorusGeometry(BIN.foot + 0.0006, 0.0028, 8, 64).rotateX(Math.PI / 2), solid, {
        castShadow: false,
      }),
      0,
      0.0028,
      0,
    ),
  );
  group.add(
    place(makeMesh(new CylinderGeometry(BIN.foot, BIN.foot, 0.003, 64), solid), 0, 0.0045, 0),
  );
  // Soft shadow where the foot meets the floor.
  group.add(
    place(
      contactShadow({
        width: BIN.foot * 2,
        depth: BIN.foot * 2,
        radius: BIN.foot,
        spread: 0.03,
        strength: 0.55,
      }),
      0,
      0.0005,
      0,
    ),
  );
  return group;
}

/** Bin under the desk, overflowing, with a few paper balls that missed. */
export function buildBin(): Group {
  const group = new Group();
  const binX = 0.62;
  const binZ = ROOM.backZ + 0.3;
  group.add(place(binShell(), binX, 0, binZ));

  const rng = createRng(12);
  const balls: Vector3[] = [
    new Vector3(binX - 0.03, 0.29, binZ + 0.02),
    new Vector3(binX + 0.05, 0.31, binZ - 0.03),
    new Vector3(binX + 0.01, 0.34, binZ + 0.01),
    new Vector3(binX + 0.22, 0.035, binZ + 0.18),
    new Vector3(binX - 0.2, 0.035, binZ + 0.3),
    new Vector3(binX + 0.4, 0.035, binZ + 0.45),
  ];
  // Off-white printer paper, a step below the white of the walls' highlights.
  const paper = new MeshStandardMaterial({ color: '#d6d2c8', roughness: 0.95, flatShading: true });
  balls.forEach((position, index) => {
    const r = 0.03 + rng() * 0.01;
    const ball = makeMesh(crumpledPaper(index * 7 + 3), paper);
    ball.scale.set(r, r * (0.8 + rng() * 0.25), r * (0.9 + rng() * 0.2));
    ball.position.copy(position);
    ball.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    group.add(ball);
  });
  return group;
}
