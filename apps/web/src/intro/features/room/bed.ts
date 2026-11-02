import {
  BoxGeometry,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three';

import { BED, NIGHTSTAND, ROOM } from '@/intro/shared/layout';
import { type Daylight, nightLamp } from '@/intro/shared/render/daylight';
import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import type { Quality } from '@/intro/shared/render/quality';

import { pillow } from './bedPillow';
import { drape, folds } from './cloth';
import { fabric } from './fabric';
import { drumShade } from './lampShade';
import { oak } from './textures';

const WIDTH = BED.maxX - BED.minX;
const LENGTH = BED.headZ - BED.footZ;
const CX = (BED.minX + BED.maxX) / 2;
const CZ = (BED.footZ + BED.headZ) / 2;
const FRAME_TOP = BED.mattressTopY - 0.22;

/**
 * One upholstered channel of the headboard: a slab whose front swells out
 * between deep sewn seams at its sides and pulls in at the top and bottom,
 * like foam pushing against the cloth.
 */
function channelGeometry(width: number, height: number, depth: number): BufferGeometry {
  const geometry = new BoxGeometry(width, height, depth, 12, 48, 2);
  const position = geometry.attributes.position;
  if (!position) return geometry;
  const lumps = folds(53);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const nx = x / (width / 2);
    const ny = y / (height / 2);
    // Front is -z, towards the room.
    const front = Math.max(0, -z / (depth / 2));
    const puff = (1 - Math.abs(nx) ** 2.4) * (1 - Math.abs(ny) ** 10);
    const swell = 0.026 * puff * (1 + 0.12 * lumps(nx, ny * 6));
    // The cloth rolls over the top edge instead of ending square.
    const roll = Math.max(0, ny - 0.94) / 0.06;
    position.setXYZ(
      i,
      x * (1 - 0.1 * front * Math.abs(ny) ** 12),
      y - front * 0.012 * roll * roll,
      z - front * swell,
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Low oak frame on short legs, and a channel-tufted headboard. */
function buildFrame(): Group {
  const group = new Group();
  const wood = oak(41);
  const baseHeight = 0.22;
  const rail = 0.045;
  // A slightly proud top rail over a recessed side panel, so the frame
  // reads as joinery rather than one block.
  group.add(
    place(
      box(WIDTH + 0.07, rail, LENGTH + 0.04, wood, { radius: 0.01, segments: 3 }),
      CX,
      FRAME_TOP - rail / 2,
      CZ + 0.015,
    ),
  );
  group.add(
    place(
      box(WIDTH + 0.04, baseHeight - rail, LENGTH + 0.01, oak(42), { radius: 0.006 }),
      CX,
      FRAME_TOP - rail - (baseHeight - rail) / 2,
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

  const upholstery = fabric({
    color: [78, 84, 102],
    seed: 52,
    repeat: [0.4, 2],
    creases: 3,
    sheen: 0.5,
    weave: 1.4,
  });
  const channels = 5;
  const channel = (WIDTH + 0.08) / channels;
  for (let i = 0; i < channels; i++) {
    group.add(
      place(
        makeMesh(channelGeometry(channel - 0.003, 0.9, 0.07), upholstery),
        BED.minX - 0.04 + (i + 0.5) * channel,
        0.65,
        BED.headZ + 0.05,
      ),
    );
  }
  return group;
}

/** Mattress, a filled duvet with its top turned back, stuffed pillows and a throw. */
function buildBedding(): Group {
  const group = new Group();
  const sheet = fabric({ color: [226, 222, 212], seed: 61, repeat: [2, 3], creases: 3 });
  const duvetCover = fabric({ color: [78, 98, 130], seed: 62, repeat: [3, 4], creases: 5 });
  const mattressHeight = 0.22;
  group.add(
    place(
      box(WIDTH - 0.02, mattressHeight, LENGTH - 0.04, sheet, { radius: 0.04, segments: 3 }),
      CX,
      BED.mattressTopY - mattressHeight / 2,
      CZ - 0.01,
    ),
  );

  // The quilted duvet lies on the mattress, rolls over its rounded edges and
  // hangs past the frame at the room side and the foot; against the wall it
  // is squashed flat. The head end is turned back on a slant where someone
  // got out, showing its paler reverse and the sheet beneath.
  const corner = 0.04;
  const mattressFoot = BED.footZ + 0.01;
  const duvetStart = mattressFoot + corner;
  const duvetLength = 1.45;
  const duvetZ = duvetStart + duvetLength / 2;
  const wall = ROOM.maxX - CX;
  const duvetHang = 0.04;
  const duvet = drape({
    width: WIDTH - 0.02 - 2 * corner,
    length: duvetLength,
    edge: corner,
    sideDrop: [0.3, 0.12],
    footDrop: 0.3,
    thickness: 0.055,
    puff: 0.025,
    wrinkle: 0.018,
    creases: 24,
    hang: duvetHang,
    reach: 1.45,
    flare: -0.06,
    cornerFolds: 0.035,
    quilt: { cell: 0.3, depth: 0.6 },
    turnBack: { length: 0.3, skew: 0.1 },
    wall,
    seed: 7,
  });
  const duvetLining = fabric({ color: [116, 134, 164], seed: 66, repeat: [3, 4], creases: 4 });
  group.add(
    place(makeMesh(duvet.geometry, [duvetCover, duvetLining]), CX, BED.mattressTopY, duvetZ),
  );
  /** Height of the duvet's top at a point on the bed, from the mattress. */
  const onDuvet = (x: number, z: number) => duvet.surface(x - CX, z - duvetZ);

  // Two pillows: one lying flat with the hollow of a head in it, the other
  // propped askew against the headboard, a mustard cushion leaning on it.
  const pillowCase = fabric({ color: [234, 230, 220], seed: 63, repeat: [1, 1], creases: 5 });
  group.add(
    place(
      pillow(pillowCase, {
        width: 0.62,
        depth: 0.42,
        height: 0.17,
        seed: 20,
        dent: { u: 0.08, v: -0.12, depth: 0.42 },
        flatten: 0.6,
        lean: 0.3,
      }),
      CX - 0.29,
      BED.mattressTopY + 0.062,
      BED.headZ - 0.255,
      [0, 0.06, 0],
    ),
  );
  group.add(
    place(
      pillow(pillowCase, {
        width: 0.62,
        depth: 0.42,
        height: 0.17,
        seed: 21,
        dent: { u: -0.15, v: 0.1, depth: 0.15 },
        flatten: 0.7,
      }),
      CX + 0.3,
      BED.mattressTopY + 0.2,
      BED.headZ - 0.18,
      [-0.9, -0.14, 0.06],
    ),
  );
  const mustard = fabric({ color: [192, 140, 66], seed: 64, repeat: [1, 1], creases: 4 });
  group.add(
    place(
      pillow(mustard, { width: 0.4, depth: 0.4, height: 0.13, seed: 23, piping: 0.005 }),
      CX + 0.2,
      BED.mattressTopY + 0.17,
      BED.headZ - 0.38,
      [-1.05, 0.3, 0.04],
    ),
  );

  // Striped throw across the foot of the bed, lying on the duvet and
  // hanging over both sides.
  const throwRug = fabric({
    color: [200, 190, 172],
    seed: 65,
    repeat: [3, 1],
    stripes: { color: [160, 70, 54], every: 110, width: 9 },
    creases: 4,
  });
  const throwZ = BED.footZ + 0.36;
  const throwCloth = drape({
    width: WIDTH - 0.02 - 2 * corner,
    length: 0.5,
    edge: duvet.outerEdge,
    sideDrop: [0.26, 0.1],
    footDrop: 0,
    thickness: 0.01,
    puff: 0,
    wrinkle: 0.007,
    creases: 6,
    hang: 0.03,
    reach: 1.45,
    clearance: duvetHang + 0.004,
    wall,
    base: (x, z) => onDuvet(x + CX, z + throwZ),
    seed: 9,
    density: 55,
  });
  group.add(place(makeMesh(throwCloth.geometry, throwRug), CX, BED.mattressTopY, throwZ));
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
    up: 1.7,
    down: 2.4,
    reach: 3.2,
    fill: 0.9,
    // Out over the bed, clear of the wall behind the lamp.
    bounceAt: [0, 0.6, -0.9],
    shadowSize: quality.shadows ? quality.lampShadowSize : undefined,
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
