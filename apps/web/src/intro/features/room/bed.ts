import { CylinderGeometry, Group, MeshStandardMaterial, SphereGeometry } from 'three';

import { BED, NIGHTSTAND } from '@/intro/shared/layout';
import { type Daylight, nightLamp } from '@/intro/shared/render/daylight';
import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import type { Quality } from '@/intro/shared/render/quality';

import { drape, drapeSurface, pillow } from './cloth';
import { fabric } from './fabric';
import { drumShade } from './lampShade';
import { oak } from './textures';

const WIDTH = BED.maxX - BED.minX;
const LENGTH = BED.headZ - BED.footZ;
const CX = (BED.minX + BED.maxX) / 2;
const CZ = (BED.footZ + BED.headZ) / 2;
const FRAME_TOP = BED.mattressTopY - 0.22;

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

/** Mattress, a filled duvet with its top turned back, stuffed pillows and a throw. */
function buildBedding(): Group {
  const group = new Group();
  const sheet = fabric({ color: [226, 222, 212], seed: 61, repeat: [2, 3], creases: 3 });
  const duvetCover = fabric({ color: [78, 98, 130], seed: 62, repeat: [2, 2], creases: 5 });
  const mattressHeight = 0.22;
  group.add(
    place(
      box(WIDTH - 0.02, mattressHeight, LENGTH - 0.04, sheet, { radius: 0.04, segments: 3 }),
      CX,
      BED.mattressTopY - mattressHeight / 2,
      CZ - 0.01,
    ),
  );

  // The duvet lies on the mattress and hangs over the sides and the foot,
  // stopping just short of the frame. Everything else on the bed lies on it.
  const lift = 0.025;
  const duvetLength = 1.45;
  const duvetZ = BED.footZ + duvetLength / 2;
  const duvetShape = {
    width: WIDTH,
    length: duvetLength,
    sideDrop: 0.22,
    footDrop: 0.22,
    puff: 0.05,
    wrinkle: 0.008,
    seed: 7,
  };
  const duvetTop = drapeSurface(duvetShape);
  /** Height of the duvet's top at a point on the bed, from the mattress. */
  const onDuvet = (x: number, z: number) => duvetTop(x - CX, z - duvetZ);
  group.add(place(makeMesh(drape(duvetShape), duvetCover), CX, BED.mattressTopY + lift, duvetZ));

  // Top edge folded back, showing the lighter lining; it rolls down at the
  // head end, hiding the duvet's edge.
  const foldLength = 0.2;
  const foldZ = duvetZ + duvetLength / 2 - foldLength / 2 + 0.015;
  group.add(
    place(
      makeMesh(
        drape({
          width: WIDTH + 0.03,
          length: foldLength,
          sideDrop: 0.2,
          footDrop: 0.03,
          headDrop: 0.06,
          puff: 0.012,
          wrinkle: 0.005,
          seed: 8,
          base: (x, z) => onDuvet(x + CX, z + foldZ) + 0.012,
        }),
        sheet,
      ),
      CX,
      BED.mattressTopY + lift,
      foldZ,
    ),
  );

  const pillowCase = fabric({ color: [234, 230, 220], seed: 63, repeat: [1, 1], creases: 5 });
  for (const side of [-1, 1]) {
    group.add(
      place(
        makeMesh(pillow(0.52, 0.15, 0.37, 20 + side), pillowCase),
        CX + side * 0.28,
        BED.mattressTopY + 0.075,
        BED.headZ - 0.26,
        [-0.32, side * 0.05, side * 0.02],
      ),
    );
  }
  const mustard = fabric({ color: [192, 140, 66], seed: 64, repeat: [1, 1], creases: 4 });
  group.add(
    place(
      makeMesh(pillow(0.37, 0.12, 0.33, 23), mustard),
      CX + 0.12,
      BED.mattressTopY + 0.11,
      BED.headZ - 0.5,
      [-0.62, 0.25, 0],
    ),
  );

  // Striped throw across the foot of the bed, lying on the duvet and
  // hanging over both sides.
  const throwRug = fabric({
    color: [200, 190, 172],
    seed: 65,
    repeat: [1, 1],
    stripes: { color: [160, 70, 54], every: 110, width: 9 },
    creases: 4,
  });
  const throwZ = BED.footZ + 0.32;
  group.add(
    place(
      makeMesh(
        drape({
          width: WIDTH + 0.05,
          length: 0.46,
          sideDrop: 0.2,
          footDrop: 0,
          puff: 0.004,
          wrinkle: 0.005,
          seed: 9,
          base: (x, z) => onDuvet(x + CX, z + throwZ) + 0.01,
        }),
        throwRug,
      ),
      CX,
      BED.mattressTopY + lift,
      throwZ,
    ),
  );
  return group;
}

/** Bedside table with a drawer, a lamp, a paperback and a phone. */
function buildNightstand(quality: Quality): { group: Group; daylight: Daylight } {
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
      makeMesh(new SphereGeometry(0.075, 24, 16), plastic('#6f7d72', 0.25)),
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
  const shade = drumShade({
    top: 0.1,
    bottom: 0.13,
    height: 0.16,
    color: '#ffb36b',
    up: 2.2,
    down: 2.4,
    reach: 3.2,
    fill: 0.9,
    shadowSize: quality.lampShadowSize,
  });
  shade.group.position.set(lampX, shadeY, lampZ);
  group.add(shade.group);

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
  return { group, daylight: nightLamp(shade.lights, shade.glows) };
}

/** The bed along the right wall with its bedside table and reading lamp. */
export function buildBed(quality: Quality): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'bed';
  const nightstand = buildNightstand(quality);
  group.add(buildFrame(), buildBedding(), nightstand.group);
  return { group, daylight: nightstand.daylight };
}

/** Where the bedside lamp's shade is, for the baked reflections. */
export const BEDSIDE_LAMP: [number, number, number] = [
  NIGHTSTAND.x - 0.09,
  NIGHTSTAND.height + 0.29,
  NIGHTSTAND.z + 0.05,
];
