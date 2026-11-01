import { CatmullRomCurve3, Group, MeshStandardMaterial, Vector3 } from 'three';

import { makeMesh, rod } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import { aimLeaf, buildPot, leafGeometry, type LeafLook, leafLook, stem } from './plantParts';
import {
  MONSTERA_STALK,
  monsteraLeafTextures,
  POTHOS_STALK,
  pothosLeafTextures,
  potteryTexture,
  snakeLeafTextures,
} from './plantTextures';

const UP = new Vector3(0, 1, 0);

/** One monstera leaf: where its stalk ends and how its blade hangs. */
interface MonsteraLeaf {
  /** Heading from the pot; 0 is +z, π/2 is +x. */
  az: number;
  /** Horizontal distance from the pot's centre to where the stalk meets the blade. */
  reach: number;
  height: number;
  length: number;
  /** Tilt of the blade, tip down, in radians. */
  pitch: number;
  kind: 'young' | 'mature' | 'holes' | 'old';
}

/**
 * Leaves of the floor monstera, kept to headings between the room (+x) and
 * the window (-z): the wall, the curtain and the wardrobe crowd the rest.
 * Outer leaves are the old ones, low and spread; new leaves stand in the middle.
 */
const MONSTERA_LEAVES: MonsteraLeaf[] = [
  { az: 0.9, reach: 0.15, height: 0.84, length: 0.27, pitch: 0.55, kind: 'mature' },
  { az: 1.3, reach: 0.3, height: 0.7, length: 0.38, pitch: 0.75, kind: 'old' },
  { az: 1.55, reach: 0.2, height: 1.04, length: 0.4, pitch: 0.45, kind: 'holes' },
  { az: 1.95, reach: 0.33, height: 0.86, length: 0.42, pitch: 0.62, kind: 'mature' },
  { az: 2.3, reach: 0.18, height: 1.2, length: 0.37, pitch: 0.38, kind: 'holes' },
  { az: 2.62, reach: 0.28, height: 0.95, length: 0.4, pitch: 0.55, kind: 'mature' },
  { az: 2.98, reach: 0.2, height: 1.12, length: 0.34, pitch: 0.5, kind: 'holes' },
  { az: 3.3, reach: 0.12, height: 0.88, length: 0.29, pitch: 0.6, kind: 'mature' },
  { az: 1.9, reach: 0.06, height: 1.3, length: 0.23, pitch: 0.12, kind: 'young' },
  { az: 2.75, reach: 0.04, height: 1.2, length: 0.2, pitch: -0.15, kind: 'young' },
  { az: 1.05, reach: 0.09, height: 1.1, length: 0.25, pitch: 0.3, kind: 'young' },
];

/**
 * Monstera deliciosa about 1.3 m tall in a cream stoneware pot: split,
 * heart-shaped leaves on long arching stalks, a thick stem at the soil and
 * an aerial root hanging over the rim. Its base sits at the origin.
 */
export function buildMonstera(): Group {
  const group = new Group();
  const { group: pot, soilY } = buildPot({
    height: 0.36,
    top: 0.165,
    bottom: 0.125,
    wall: 0.012,
    soilDrop: 0.035,
    material: new MeshStandardMaterial({
      map: potteryTexture([222, 215, 202], 21, 'stoneware'),
      roughness: 0.42,
    }),
    seed: 22,
  });
  group.add(pot);

  const looks: Record<MonsteraLeaf['kind'], LeafLook> = {
    young: leafLook(monsteraLeafTextures({ seed: 31, splits: 0, holes: false, age: 'young' }), {
      roughness: 0.55,
    }),
    mature: leafLook(monsteraLeafTextures({ seed: 32, splits: 5, holes: false, age: 'mature' })),
    holes: leafLook(monsteraLeafTextures({ seed: 33, splits: 6, holes: true, age: 'mature' })),
    old: leafLook(monsteraLeafTextures({ seed: 34, splits: 4, holes: true, age: 'old' }), {
      roughness: 0.72,
      clearcoat: 0.05,
    }),
  };
  const stalk = new MeshStandardMaterial({ color: '#58773b', roughness: 0.48 });
  const bark = new MeshStandardMaterial({ color: '#6a6440', roughness: 0.75 });
  const rng = createRng(41);

  MONSTERA_LEAVES.forEach((spec, index) => {
    const { az, reach, height, length, pitch, kind } = spec;
    const out = new Vector3(Math.sin(az), 0, Math.cos(az));
    const along = (r: number, y: number) => out.clone().multiplyScalar(r).setY(y);
    const rise = height - soilY;
    const young = kind === 'young';
    group.add(
      stem(
        [
          along(0.02, soilY - 0.02),
          along(0.03 + reach * 0.08, soilY + rise * 0.4),
          along(reach * 0.55, soilY + rise * 0.83),
          along(reach, height),
        ],
        young ? 0.006 : 0.0085,
        young ? 0.0035 : 0.005,
        stalk,
        18,
        6,
      ),
    );
    const leaf = makeMesh(
      leafGeometry({
        length,
        width: length * 0.9,
        base: MONSTERA_STALK,
        along: 18,
        across: 14,
        // New leaves are still half rolled; older ones open out, the two
        // halves hang off the midrib like a tent and the margin ripples
        // where the segments between the splits flop their own way.
        fold: young ? 0.3 : 0.18,
        cup: young ? length * 0.12 : -length * (0.2 + rng() * 0.08),
        bend: young ? 0.25 : 0.55 + pitch * 0.6,
        twist: (rng() - 0.5) * 0.45,
        wave: young ? 0.002 : 0.011,
        seed: 50 + index,
        widths: looks[kind].widths,
      }),
      looks[kind].material,
    );
    leaf.position.copy(along(reach, height));
    leaf.rotation.set(pitch, az, (rng() - 0.5) * 0.4, 'YXZ');
    group.add(leaf);
  });

  // Woody stem where the stalks leave the soil.
  for (const [x, z, h] of [
    [0.012, 0.01, 0.07],
    [-0.016, 0.004, 0.05],
    [0.002, -0.018, 0.06],
  ] as const) {
    group.add(
      rod(new Vector3(x, soilY - 0.01, z), new Vector3(x * 1.6, soilY + h, z * 1.6), 0.016, bark),
    );
  }
  // Aerial root out of the stem, over the rim and down the outside of the pot.
  const root = new MeshStandardMaterial({ color: '#5b4a35', roughness: 0.85 });
  const rootOut = new Vector3(Math.sin(1.7), 0, Math.cos(1.7));
  const rootAt = (r: number, y: number) => rootOut.clone().multiplyScalar(r).setY(y);
  group.add(
    stem(
      [rootAt(0.02, soilY + 0.06), rootAt(0.11, 0.39), rootAt(0.172, 0.355), rootAt(0.18, 0.24)],
      0.0045,
      0.003,
      root,
      16,
      6,
    ),
  );
  return group;
}

/**
 * Snake plant (Dracaena trifasciata) about 0.35 m tall in a terracotta pot:
 * a rosette of upright, channelled, banded leaves. Base at the origin.
 */
export function buildSnakePlant(): Group {
  const group = new Group();
  const { group: pot, soilY } = buildPot({
    height: 0.085,
    top: 0.05,
    bottom: 0.037,
    wall: 0.007,
    collar: { height: 0.02, out: 0.005 },
    soilDrop: 0.012,
    material: new MeshStandardMaterial({
      map: potteryTexture([178, 100, 62], 51, 'terracotta'),
      roughness: 0.92,
    }),
    seed: 52,
  });
  group.add(pot);

  const looks = [61, 62, 63].map((seed) =>
    leafLook(snakeLeafTextures(seed), { roughness: 0.5, clearcoat: 0.15, bump: 1.5 }),
  );
  const rng = createRng(64);
  const leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const look = looks[i % looks.length];
    if (!look) continue;
    const az = i * 2.39996 + (rng() - 0.5) * 0.3;
    // Inner leaves first: tall and upright; outer ones shorter and leaning out.
    const outer = i / (leaves - 1);
    const height = 0.32 - outer * 0.12 + (rng() - 0.5) * 0.06;
    const lean = 0.04 + outer * 0.22 + rng() * 0.06;
    const leaf = makeMesh(
      leafGeometry({
        length: height,
        width: 0.036 + rng() * 0.018,
        along: 8,
        across: 4,
        fold: 0.45,
        bend: 0.08 + lean * 0.8,
        twist: (rng() - 0.5) * 0.9,
        seed: 70 + i,
        widths: look.widths,
      }),
      look.material,
    );
    const r = 0.004 + outer * 0.012;
    leaf.position.set(Math.sin(az) * r, soilY - 0.01, Math.cos(az) * r);
    leaf.rotation.set(-Math.PI / 2 + lean, az, (rng() - 0.5) * 0.6, 'YXZ');
    group.add(leaf);
  }
  return group;
}

/** Pothos vines in pot-local metres, from the soil outwards. */
function pothosVines(soilY: number): Vector3[][] {
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  return [
    // Over the front-left rim and out along the desk.
    [
      v(-0.005, soilY, 0.005),
      v(-0.02, 0.125, 0.025),
      v(-0.048, 0.112, 0.052),
      v(-0.068, 0.07, 0.072),
      v(-0.08, 0.02, 0.09),
      v(-0.095, 0.006, 0.125),
      v(-0.11, 0.005, 0.16),
    ],
    // Over the left rim, hanging down the side of the pot.
    [
      v(0, soilY, 0),
      v(-0.03, 0.13, -0.005),
      v(-0.062, 0.105, -0.015),
      v(-0.072, 0.06, -0.025),
      v(-0.08, 0.02, -0.04),
    ],
    // A short arch over the front.
    [v(0.008, soilY, 0), v(0.015, 0.13, 0.03), v(0.03, 0.11, 0.062), v(0.04, 0.07, 0.075)],
    // Towards the wall.
    [v(0, soilY, -0.005), v(0.005, 0.14, -0.03), v(0.01, 0.12, -0.065), v(0.012, 0.08, -0.08)],
    // New growth standing up in the middle.
    [v(0, soilY, 0), v(0.005, 0.15, 0.005), v(0.012, 0.19, 0)],
    [v(-0.004, soilY, 0.002), v(-0.012, 0.145, -0.008), v(-0.02, 0.175, -0.012)],
  ];
}

/**
 * Golden pothos in a small matte stoneware pot, 0.12 m across: a few vines
 * arch over the rim, one trailing out across the desk, with heart-shaped
 * variegated leaves that shrink towards the growing tips. Base at the origin.
 */
export function buildPothos(): Group {
  const group = new Group();
  const { group: pot, soilY } = buildPot({
    height: 0.092,
    top: 0.056,
    bottom: 0.046,
    wall: 0.006,
    soilDrop: 0.012,
    material: new MeshStandardMaterial({
      map: potteryTexture([196, 186, 170], 81, 'stoneware'),
      roughness: 0.88,
    }),
    seed: 82,
  });
  group.add(pot);

  const mature = [91, 92, 93].map((seed) =>
    leafLook(pothosLeafTextures(seed, 'mature'), { roughness: 0.45, clearcoat: 0.35 }),
  );
  const young = leafLook(pothosLeafTextures(94, 'young'), { roughness: 0.45, clearcoat: 0.35 });
  const old = leafLook(pothosLeafTextures(95, 'old'), { roughness: 0.65, clearcoat: 0.1 });
  const vineMaterial = new MeshStandardMaterial({ color: '#6c8a3d', roughness: 0.5 });
  const rng = createRng(96);
  let count = 0;

  for (const points of pothosVines(soilY)) {
    group.add(stem(points, 0.0024, 0.0016, vineMaterial, 24, 5));
    const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.5);
    const length = curve.getLength();
    const nodes = Math.max(2, Math.round(length / 0.032));
    for (let k = 0; k < nodes; k++) {
      const u = 0.25 + (0.75 * (k + 0.5)) / nodes;
      const at = curve.getPointAt(Math.min(u, 0.98));
      const tangent = curve.getTangentAt(Math.min(u, 0.98));
      const side = new Vector3().crossVectors(tangent, UP);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize().multiplyScalar(k % 2 === 0 ? 1 : -1);
      const radial = at.clone().setY(0);
      if (radial.lengthSq() > 1e-6) radial.normalize();
      const direction = side
        .clone()
        .multiplyScalar(0.85)
        .addScaledVector(tangent, 0.45)
        .add(new Vector3(0, -0.2, 0))
        .normalize();
      const onDesk = at.y < 0.03;
      if (onDesk) direction.setY(Math.max(direction.y, 0.08)).normalize();
      const size = 0.052 - 0.018 * u + rng() * 0.01;

      const origin = at
        .clone()
        .addScaledVector(side, 0.007)
        .add(new Vector3(0, onDesk ? 0.003 : 0.005, 0));
      group.add(rod(at, origin, 0.0012, vineMaterial, { radialSegments: 5 }));
      const look = count === 2 ? old : u > 0.85 ? young : (mature[count % mature.length] ?? young);
      const leaf = makeMesh(
        leafGeometry({
          length: size,
          width: size * 0.78,
          base: POTHOS_STALK,
          along: 6,
          across: 6,
          fold: 0.18,
          cup: -size * 0.08,
          bend: onDesk ? 0.08 : 0.3 + rng() * 0.3,
          twist: (rng() - 0.5) * 0.4,
          wave: 0.0008,
          seed: 100 + count,
          widths: look.widths,
        }),
        look.material,
      );
      leaf.position.copy(origin);
      aimLeaf(leaf, direction, UP.clone().addScaledVector(radial, 0.5), (rng() - 0.5) * 0.3);
      group.add(leaf);
      count++;
    }
  }
  return group;
}
