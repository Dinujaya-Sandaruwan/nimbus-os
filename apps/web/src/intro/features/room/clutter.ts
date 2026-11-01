import {
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  PlaneGeometry,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { createCanvas, canvasTexture } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { buildBackpack } from './backpack';
import { buildPower } from './power';
import { cardboardTexture, pizzaLidTexture } from './textures';

/** Moving boxes nobody unpacked, stacked under the notice board, pizza box on top. */
function buildBoxes(): Group {
  const group = new Group();
  const big = new MeshStandardMaterial({ map: cardboardTexture(7), roughness: 0.95 });
  const small = new MeshStandardMaterial({ map: cardboardTexture(19), roughness: 0.95 });
  const x = CORKBOARD.x - 0.2;
  const z = ROOM.backZ + 0.3;
  group.add(place(box(0.55, 0.42, 0.45, big, { radius: 0.01 }), x, 0.21, z, [0, 0.08, 0]));
  group.add(
    place(box(0.42, 0.3, 0.36, small, { radius: 0.01 }), x + 0.05, 0.57, z + 0.02, [0, -0.12, 0]),
  );

  const pizza = new MeshStandardMaterial({ color: '#c9a778', roughness: 0.9 });
  const lid = box(0.36, 0.035, 0.36, pizza, { radius: 0.004 });
  group.add(place(lid, x + 0.02, 0.74, z + 0.04, [0, 0.35, 0]));
  // The printed top of the lid.
  const print = makeMesh(
    new PlaneGeometry(0.352, 0.352),
    new MeshStandardMaterial({ map: pizzaLidTexture(), roughness: 0.85 }),
    { castShadow: false },
  );
  group.add(place(print, x + 0.02, 0.7578, z + 0.04, [-Math.PI / 2, 0, 0.35]));
  return group;
}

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

/**
 * Alpha for a perforated steel bin: staggered round holes, with plain bands
 * at the rim and the foot where the sheet is folded and spot-welded.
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
    if (y < 22 || y > height - 30) continue;
    for (let col = 0; col * pitch < width; col++) {
      const x = col * pitch + (row % 2 ? pitch / 2 : 0);
      ctx.beginPath();
      ctx.arc(x, y, 2.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvasTexture(canvas, { color: false });
}

/** Bin under the desk, overflowing, with a few paper balls that missed. */
function buildBin(): Group {
  const group = new Group();
  // Powder-coated perforated steel: you can see the paper through the sides.
  const steel = { color: '#2e2f33', roughness: 0.5, metalness: 0.5 };
  const mesh = new MeshStandardMaterial({
    ...steel,
    alphaMap: perforation(),
    alphaTest: 0.5,
    side: DoubleSide,
  });
  const solid = new MeshStandardMaterial(steel);
  const binX = 0.62;
  const binZ = ROOM.backZ + 0.3;
  group.add(
    place(makeMesh(new CylinderGeometry(0.13, 0.11, 0.3, 48, 1, true), mesh), binX, 0.15, binZ),
  );
  group.add(place(makeMesh(new CylinderGeometry(0.11, 0.11, 0.005, 48), solid), binX, 0.003, binZ));
  // Rolled rim round the top.
  group.add(
    place(
      makeMesh(new TorusGeometry(0.13, 0.004, 8, 48).rotateX(Math.PI / 2), solid, {
        castShadow: false,
      }),
      binX,
      0.3,
      binZ,
    ),
  );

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

export function buildClutter(): Group {
  const group = new Group();
  group.name = 'clutter';
  group.add(buildBoxes(), buildBin(), buildPower(), buildBackpack());
  return group;
}
