import {
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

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

/** Bin under the desk, overflowing, with a few paper balls that missed. */
function buildBin(): Group {
  const group = new Group();
  const mesh = new MeshStandardMaterial({
    color: '#2a2c33',
    roughness: 0.6,
    metalness: 0.4,
    side: DoubleSide,
  });
  const binX = 0.62;
  const binZ = ROOM.backZ + 0.3;
  group.add(
    place(makeMesh(new CylinderGeometry(0.13, 0.11, 0.3, 28, 1, true), mesh), binX, 0.15, binZ),
  );
  group.add(place(makeMesh(new CylinderGeometry(0.11, 0.11, 0.005, 28), mesh), binX, 0.003, binZ));

  const rng = createRng(12);
  const balls: Vector3[] = [
    new Vector3(binX - 0.03, 0.29, binZ + 0.02),
    new Vector3(binX + 0.05, 0.31, binZ - 0.03),
    new Vector3(binX + 0.01, 0.34, binZ + 0.01),
    new Vector3(binX + 0.22, 0.035, binZ + 0.18),
    new Vector3(binX - 0.2, 0.035, binZ + 0.3),
    new Vector3(binX + 0.4, 0.035, binZ + 0.45),
  ];
  const paper = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshStandardMaterial({ color: '#e7e3d8', roughness: 0.95, flatShading: true }),
    balls.length,
  );
  paper.castShadow = true;
  paper.receiveShadow = true;
  const matrix = new Matrix4();
  const q = new Quaternion();
  balls.forEach((position, index) => {
    q.setFromAxisAngle(new Vector3(rng(), rng(), rng()).normalize(), rng() * Math.PI);
    const r = 0.03 + rng() * 0.01;
    matrix.compose(position, q, new Vector3(r, r * (0.8 + rng() * 0.3), r));
    paper.setMatrixAt(index, matrix);
  });
  group.add(paper);
  return group;
}

export function buildClutter(): Group {
  const group = new Group();
  group.name = 'clutter';
  group.add(buildBoxes(), buildBin(), buildPower());
  return group;
}
