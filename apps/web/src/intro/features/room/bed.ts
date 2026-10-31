import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
} from 'three';

import { BED, NIGHTSTAND } from '@/intro/shared/layout';
import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import { fabric } from './fabric';
import { woodMaps } from './textures';

const WIDTH = BED.maxX - BED.minX;
const LENGTH = BED.headZ - BED.footZ;
const CX = (BED.minX + BED.maxX) / 2;
const CZ = (BED.footZ + BED.headZ) / 2;
const FRAME_TOP = BED.mattressTopY - 0.22;
const DUVET_TOP = BED.mattressTopY + 0.06;

function oak(seed: number): MeshStandardMaterial {
  const maps = woodMaps(
    { planks: 1, dark: [74, 50, 32], light: [148, 108, 72], seed, seams: false },
    [1, 1],
  );
  return new MeshStandardMaterial({ ...maps, roughness: 1, envMapIntensity: 0.8 });
}

/** Low oak frame on short legs, and a channel-tufted headboard. */
function buildFrame(): Group {
  const group = new Group();
  const wood = oak(41);
  const baseHeight = 0.22;
  group.add(
    place(
      box(WIDTH + 0.06, baseHeight, LENGTH + 0.03, wood, { radius: 0.012 }),
      CX,
      FRAME_TOP - baseHeight / 2,
      CZ + 0.015,
    ),
  );
  const legHeight = FRAME_TOP - baseHeight;
  for (const x of [BED.minX + 0.05, BED.maxX - 0.05]) {
    for (const z of [BED.footZ + 0.05, BED.headZ - 0.03]) {
      group.add(
        place(
          makeMesh(new CylinderGeometry(0.025, 0.02, legHeight, 12), wood),
          x,
          legHeight / 2,
          z,
        ),
      );
    }
  }

  const upholstery = fabric({ color: [78, 84, 102], seed: 52, repeat: [1, 2], creases: 2 });
  const channels = 5;
  const channel = (WIDTH + 0.08) / channels;
  for (let i = 0; i < channels; i++) {
    group.add(
      place(
        box(channel - 0.004, 0.9, 0.08, upholstery, { radius: 0.035, segments: 4 }),
        BED.minX - 0.04 + (i + 0.5) * channel,
        0.65,
        BED.headZ + 0.045,
      ),
    );
  }
  return group;
}

/** Mattress, rumpled duvet with its top turned back, pillows and a throw. */
function buildBedding(): Group {
  const group = new Group();
  const sheet = fabric({ color: [226, 222, 212], seed: 61, repeat: [2, 3], creases: 3 });
  const duvet = fabric({ color: [78, 98, 130], seed: 62, repeat: [2, 2], creases: 5 });
  const mattressHeight = 0.22;
  group.add(
    place(
      box(WIDTH - 0.02, mattressHeight, LENGTH - 0.04, sheet, { radius: 0.04, segments: 3 }),
      CX,
      BED.mattressTopY - mattressHeight / 2,
      CZ - 0.01,
    ),
  );

  // The duvet hangs over the sides, so its box reaches down past the mattress.
  const duvetHeight = DUVET_TOP - FRAME_TOP + 0.01;
  const duvetLength = 1.5;
  const duvetZ = BED.footZ - 0.04 + duvetLength / 2;
  group.add(
    place(
      box(WIDTH + 0.1, duvetHeight, duvetLength, duvet, { radius: 0.06, segments: 4 }),
      CX,
      DUVET_TOP - duvetHeight / 2,
      duvetZ,
    ),
  );
  // Top edge folded back, showing the lighter cover lining.
  group.add(
    place(
      box(WIDTH + 0.1, 0.035, 0.2, sheet, { radius: 0.017, segments: 4 }),
      CX,
      DUVET_TOP + 0.004,
      duvetZ + duvetLength / 2 - 0.06,
    ),
  );

  const pillowCase = fabric({ color: [234, 230, 220], seed: 63, repeat: [1, 1], creases: 5 });
  for (const side of [-1, 1]) {
    group.add(
      place(
        box(0.5, 0.13, 0.36, pillowCase, { radius: 0.06, segments: 4 }),
        CX + side * 0.28,
        BED.mattressTopY + 0.08,
        BED.headZ - 0.26,
        [-0.35, side * 0.04, 0],
      ),
    );
  }
  const mustard = fabric({ color: [192, 140, 66], seed: 64, repeat: [1, 1], creases: 4 });
  group.add(
    place(
      box(0.36, 0.1, 0.32, mustard, { radius: 0.045, segments: 4 }),
      CX + 0.12,
      BED.mattressTopY + 0.1,
      BED.headZ - 0.48,
      [-0.6, 0.25, 0],
    ),
  );

  // Striped throw across the foot of the bed, draping over both sides.
  const throwRug = fabric({
    color: [200, 190, 172],
    seed: 65,
    repeat: [1, 1],
    stripes: { color: [160, 70, 54], every: 110, width: 9 },
    creases: 4,
  });
  const throwZ = BED.footZ + 0.3;
  group.add(
    place(
      box(WIDTH + 0.16, 0.022, 0.46, throwRug, { radius: 0.01 }),
      CX,
      DUVET_TOP + 0.011,
      throwZ,
    ),
  );
  for (const side of [-1, 1]) {
    group.add(
      place(
        box(0.022, 0.2, 0.46, throwRug, { radius: 0.01 }),
        CX + side * (WIDTH / 2 + 0.08),
        DUVET_TOP - 0.09,
        throwZ,
      ),
    );
  }
  return group;
}

/** Bedside table with a drawer, a lamp, a paperback and a phone. */
function buildNightstand(): { group: Group; light: PointLight } {
  const group = new Group();
  const { x, z, width, depth, height } = NIGHTSTAND;
  const wood = oak(43);
  const legHeight = 0.08;
  group.add(
    place(
      box(width, height - legHeight, depth, wood, { radius: 0.01 }),
      x,
      legHeight + (height - legHeight) / 2,
      z,
    ),
  );
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      group.add(
        place(
          makeMesh(new CylinderGeometry(0.014, 0.012, legHeight, 10), wood),
          x + dx * (width / 2 - 0.04),
          legHeight / 2,
          z + dz * (depth / 2 - 0.04),
        ),
      );
    }
  }
  const front = z - depth / 2;
  group.add(
    place(
      box(width - 0.04, 0.14, 0.012, oak(44), { radius: 0.004 }),
      x,
      height - 0.1,
      front - 0.004,
    ),
  );
  // Open cubby below the drawer.
  group.add(
    place(
      box(width - 0.05, 0.19, 0.01, new MeshStandardMaterial({ color: '#1a120c', roughness: 1 })),
      x,
      legHeight + 0.13,
      front - 0.001,
    ),
  );
  const brass = metal('#b08a4a', 0.32);
  group.add(
    place(makeMesh(new SphereGeometry(0.014, 12, 10), brass), x, height - 0.1, front - 0.018),
  );

  // Lamp: round ceramic base, brass stem, linen drum shade.
  const lampX = x - 0.09;
  const lampZ = z + 0.05;
  group.add(
    place(
      makeMesh(new SphereGeometry(0.075, 24, 16), plastic('#cbbba3', 0.7)),
      lampX,
      height + 0.07,
      lampZ,
    ),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.008, 0.008, 0.12, 10), brass),
      lampX,
      height + 0.19,
      lampZ,
    ),
  );
  const shadeY = height + 0.29;
  const linen = new MeshStandardMaterial({
    color: '#e9dcc4',
    emissive: '#ffb066',
    emissiveIntensity: 0.35,
    roughness: 0.9,
    side: DoubleSide,
  });
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.1, 0.13, 0.16, 40, 1, true), linen, { castShadow: false }),
      lampX,
      shadeY,
      lampZ,
    ),
  );
  // Diffuser across the top, so looking down never shows the hot inside of the shade.
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.1, 0.1, 0.004, 40), linen, { castShadow: false }),
      lampX,
      shadeY + 0.078,
      lampZ,
    ),
  );
  const light = new PointLight('#ffb36b', 1.1, 3.4, 2);
  light.position.set(lampX, shadeY - 0.02, lampZ);
  group.add(light);

  const paperback = new Group();
  paperback.add(place(box(0.13, 0.025, 0.2, plastic('#2d4a6b', 0.6), { radius: 0.003 }), 0, 0, 0));
  paperback.add(
    place(
      box(0.122, 0.02, 0.19, new MeshStandardMaterial({ color: '#e6dfcc', roughness: 0.9 })),
      0.005,
      0,
      0,
    ),
  );
  group.add(place(paperback, x + 0.11, height + 0.013, z - 0.04, [0, 0.35, 0]));
  group.add(
    place(
      box(0.075, 0.008, 0.155, plastic('#121316', 0.3), { radius: 0.006 }),
      x + 0.1,
      height + 0.03,
      z - 0.03,
      [0, -0.2, 0],
    ),
  );
  return { group, light };
}

/** The bed along the right wall with its bedside table and reading lamp. */
export function buildBed(): Group {
  const group = new Group();
  group.name = 'bed';
  group.add(buildFrame(), buildBedding(), buildNightstand().group);
  return group;
}

/** Where the bedside lamp's shade is, for the baked reflections. */
export const BEDSIDE_LAMP: [number, number, number] = [
  NIGHTSTAND.x - 0.09,
  NIGHTSTAND.height + 0.29,
  NIGHTSTAND.z + 0.05,
];
