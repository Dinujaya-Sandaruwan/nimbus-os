import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  TubeGeometry,
  Vector3,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import { rugTextures } from './rugTextures';

const WIDTH = 2.1;
const DEPTH = 1.9;
const CENTRE = new Vector3(-0.2, 0, 0.35);
/** A heavy flat-weave kilim: thick enough to show an edge on the floor. */
const THICKNESS = 0.009;

/** Height of the rug's top at local (x, z): lying flat, with a ruck and one curled corner. */
function surface(x: number, z: number): number {
  // A shallow diagonal ruck where the chair keeps shoving it.
  const angle = 0.6;
  const across = x * Math.cos(angle) + z * Math.sin(angle) - 0.35;
  const along = -x * Math.sin(angle) + z * Math.cos(angle);
  const ruck = 0.017 * Math.exp(-((across / 0.05) ** 2)) * Math.exp(-((along / 0.5) ** 2));
  // It never lies quite flat: long, shallow swells from being rolled and walked on.
  const swell =
    0.0022 * Math.sin(x * 5.1 + 1) * Math.sin(z * 4.3 + 0.4) + 0.0012 * Math.sin(x * 11 - z * 7);
  // The front-left corner has curled up, as kilims do once they've been rolled.
  const fromCorner = (x + WIDTH / 2 + (DEPTH / 2 - z)) / Math.SQRT2;
  const curl = fromCorner < 0.32 ? 0.05 * (1 - fromCorner / 0.32) ** 2.2 : 0;
  return THICKNESS + Math.max(-THICKNESS * 0.4, swell) + ruck + curl;
}

/**
 * The woven top on a 2 cm grid. Normals come from the surface itself rather
 * than from the triangles, so the ruck and the curl shade as smoothly as on a
 * grid four times as dense.
 */
function weave(): BufferGeometry {
  const geometry = new PlaneGeometry(WIDTH, DEPTH, 105, 95).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const e = 0.001;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, surface(x, z));
    const dx = (surface(x + e, z) - surface(x - e, z)) / (2 * e);
    const dz = (surface(x, z + e) - surface(x, z - e)) / (2 * e);
    const length = Math.hypot(dx, 1, dz);
    normal.setXYZ(i, -dx / length, 1 / length, -dz / length);
  }
  return geometry;
}

/** The overcast binding wrapped round the edge, which also gives the rug its thickness. */
function binding(): BufferGeometry {
  const r = THICKNESS * 0.8;
  const hw = WIDTH / 2;
  const hd = DEPTH / 2;
  const points: Vector3[] = [];
  const edge = (from: [number, number], to: [number, number], steps: number) => {
    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const x = from[0] + (to[0] - from[0]) * t;
      const z = from[1] + (to[1] - from[1]) * t;
      points.push(new Vector3(x, surface(x, z) - r * 0.6, z));
    }
  };
  edge([-hw, -hd], [hw, -hd], 60);
  edge([hw, -hd], [hw, hd], 60);
  edge([hw, hd], [-hw, hd], 60);
  edge([-hw, hd], [-hw, -hd], 60);
  const curve = new CatmullRomCurve3(points, true, 'catmullrom', 0.1);
  return new TubeGeometry(curve, 480, r, 6, true);
}

/**
 * Fringe at both short ends: tassels of three twisted strands each, flat
 * ribbons lying on the floor in loose, uncombed curves.
 */
function fringe(): BufferGeometry {
  const rng = createRng(77);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const width = 0.0034;
  const segments = 5;
  for (const side of [-1, 1]) {
    const tassels = 76;
    for (let t = 0; t < tassels; t++) {
      const z = -DEPTH / 2 + ((t + 0.5) / tassels) * DEPTH;
      const rootY = surface((side * WIDTH) / 2, z) - THICKNESS * 0.5;
      const length = 0.055 + rng() * 0.025;
      const swing = (rng() - 0.5) * 0.5;
      for (let s = 0; s < 3; s++) {
        const spread = (s - 1) * 0.0022 + (rng() - 0.5) * 0.001;
        const bend = swing + (rng() - 0.5) * 0.35;
        const base = positions.length / 3;
        for (let k = 0; k <= segments; k++) {
          const f = k / segments;
          const out = length * f;
          // Strands fall from the binding to the floor, then lie flat with a drift sideways.
          const x = (side * WIDTH) / 2 + side * out;
          const zz = z + spread + Math.sin(f * 1.3) * bend * length * 0.6;
          const y = Math.max(0.0012, rootY * (1 - Math.min(1, f * 3)) + 0.0012 + rng() * 0.0005);
          positions.push(x, y, zz - width / 2, x, y, zz + width / 2);
          normals.push(0, 1, 0, 0, 1, 0);
          if (k < segments) {
            const a = base + k * 2;
            indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Woven kilim in the middle of the floor, between the desk and the bed. */
export function buildRug(): Group {
  const group = new Group();
  group.name = 'rug';
  const { map, normalMap } = rugTextures();
  const wool = new MeshStandardMaterial({
    map,
    normalMap,
    roughness: 1,
    envMapIntensity: 0.3,
    side: DoubleSide,
  });
  const edging = new MeshStandardMaterial({ color: '#3a2a24', roughness: 1, envMapIntensity: 0.3 });
  const tassel = new MeshStandardMaterial({
    color: '#cbbd9f',
    roughness: 1,
    envMapIntensity: 0.3,
    side: DoubleSide,
  });
  group.add(
    makeMesh(weave(), wool),
    makeMesh(binding(), edging),
    makeMesh(fringe(), tassel, { castShadow: false }),
  );
  group.position.copy(CENTRE);
  return group;
}
