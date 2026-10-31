import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3,
} from 'three';

import { BED, ROOM } from '@/intro/shared/layout';
import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import { printTexture, rugTextures } from './decorTextures';

/** Woven rug in the middle of the floor, between the desk and the bed. */
function buildRug(): Group {
  const group = new Group();
  const { map, normalMap } = rugTextures();
  const rug = box(
    2.1,
    0.008,
    1.9,
    new MeshStandardMaterial({ map, normalMap, roughness: 1, envMapIntensity: 0.3 }),
    { castShadow: false },
  );
  group.add(place(rug, -0.2, 0.004, 0.35));
  return group;
}

/** Leaf lying flat with its tip along +z, for posing on a stem. */
function leafGeometry(length: number, width: number): ShapeGeometry {
  const shape = new Shape()
    .moveTo(0, 0)
    .quadraticCurveTo(width / 2, length * 0.35, 0, length)
    .quadraticCurveTo(-width / 2, length * 0.35, 0, 0);
  const geometry = new ShapeGeometry(shape, 8);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** Tall leafy plant in a ceramic pot by the window. */
function buildFloorPlant(): Group {
  const group = new Group();
  const x = ROOM.minX + 0.35;
  const z = 1.62;
  const potHeight = 0.34;
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.15, 0.115, potHeight, 32), plastic('#d8d2c6', 0.6)),
      x,
      potHeight / 2,
      z,
    ),
  );
  group.add(
    place(
      makeMesh(
        new CylinderGeometry(0.14, 0.14, 0.01, 32),
        new MeshStandardMaterial({ color: '#2a1d14', roughness: 1 }),
      ),
      x,
      potHeight - 0.02,
      z,
    ),
  );

  const rng = createRng(5);
  const stemMaterial = new MeshStandardMaterial({ color: '#4e6b3a', roughness: 0.7 });
  const leafMaterial = new MeshStandardMaterial({
    color: '#3f6e47',
    roughness: 0.55,
    side: DoubleSide,
  });
  const leaf = leafGeometry(0.24, 0.13);
  const stems = 8;
  for (let i = 0; i < stems; i++) {
    const angle = (i / stems) * Math.PI * 2 + rng() * 0.5;
    const spread = 0.06 + rng() * 0.14;
    const tip = new Vector3(
      x + Math.sin(angle) * spread,
      0.72 + rng() * 0.55,
      z + Math.cos(angle) * spread,
    );
    group.add(rod(new Vector3(x, potHeight - 0.02, z), tip, 0.006, stemMaterial));
    for (let j = 0; j < 2; j++) {
      const mesh = makeMesh(leaf, leafMaterial);
      mesh.position.copy(tip).setY(tip.y - j * 0.12);
      mesh.rotation.set(0.25 + rng() * 0.5, angle + (j - 0.5) * 1.4, 0, 'YXZ');
      group.add(mesh);
    }
  }
  return group;
}

/** Flush dome light in the middle of the ceiling, switched off. */
function buildCeilingLight(): Group {
  const group = new Group();
  const x = 0.15;
  const z = 0.3;
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.17, 0.17, 0.02, 40), metal('#d9d7d0', 0.4)),
      x,
      ROOM.ceilingY - 0.01,
      z,
    ),
  );
  const dome = makeMesh(
    new SphereGeometry(0.155, 40, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new MeshStandardMaterial({ color: '#e8e6e0', roughness: 0.35 }),
    { castShadow: false },
  );
  dome.scale.y = 0.45;
  group.add(place(dome, x, ROOM.ceilingY - 0.02, z));
  return group;
}

/** Paper print, with a faint self-light so it reads in the dim corner without glowing. */
function printMaterial(): MeshStandardMaterial {
  const map = printTexture();
  return new MeshStandardMaterial({
    map,
    emissiveMap: map,
    emissive: '#ffffff',
    emissiveIntensity: 0.12,
    roughness: 0.75,
  });
}

/** Framed print on the front wall above the headboard. */
function buildPrint(): Group {
  const group = new Group();
  const x = (BED.minX + BED.maxX) / 2;
  const y = 1.66;
  const wall = ROOM.frontZ;
  group.add(
    place(box(0.74, 0.54, 0.03, plastic('#16161a', 0.5), { radius: 0.004 }), x, y, wall - 0.015),
  );
  const picture = makeMesh(new PlaneGeometry(0.69, 0.49), printMaterial(), { castShadow: false });
  picture.rotation.y = Math.PI;
  group.add(place(picture, x, y, wall - 0.031));
  return group;
}

/** Acoustic guitar leaning on the front wall between the door and the bed. */
function buildGuitar(): Group {
  const guitar = new Group();
  const wood = plastic('#b9773d', 0.3);
  const dark = plastic('#2a1a10', 0.5);
  const bodyDepth = 0.1;
  for (const [y, r] of [
    [0.22, 0.19],
    [0.47, 0.145],
  ] as const) {
    guitar.add(
      place(makeMesh(new CylinderGeometry(r, r, bodyDepth, 40), wood), 0, y, 0, [
        Math.PI / 2,
        0,
        0,
      ]),
    );
  }
  // The front faces -z, into the room.
  const front = -bodyDepth / 2 - 0.001;
  guitar.add(
    place(makeMesh(new CylinderGeometry(0.045, 0.045, 0.002, 32), dark), 0, 0.4, front, [
      Math.PI / 2,
      0,
      0,
    ]),
  );
  guitar.add(place(box(0.14, 0.025, 0.012, dark, { radius: 0.004 }), 0, 0.15, front - 0.004));
  guitar.add(place(box(0.05, 0.52, 0.03, dark, { radius: 0.008 }), 0, 0.84, -0.02));
  guitar.add(place(box(0.075, 0.17, 0.02, dark, { radius: 0.008 }), 0, 1.18, -0.01, [0.2, 0, 0]));
  // Rosewood fretboard down the neck and over the body.
  guitar.add(
    place(box(0.046, 0.62, 0.006, plastic('#4a2e1c', 0.45), { radius: 0.002 }), 0, 0.8, -0.038),
  );

  const group = new Group();
  // Bottom of the body on the floor, the head resting against the wall.
  group.add(place(guitar, 0.45, -0.025, ROOM.frontZ - 0.32, [0.22, 0.18, 0]));
  return group;
}

/** The rest of the room: rug, plant, ceiling light, a print and a guitar. */
export function buildDecor(): Group {
  const group = new Group();
  group.name = 'decor';
  group.add(buildRug(), buildFloorPlant(), buildCeilingLight(), buildPrint(), buildGuitar());
  return group;
}
