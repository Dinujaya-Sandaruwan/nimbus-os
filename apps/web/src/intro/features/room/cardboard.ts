import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  type Material,
  type Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Vector3,
} from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import {
  certificate,
  coffeeRing,
  crushedCorner,
  type Face,
  flapSeam,
  fluteEdgeTexture,
  handhold,
  kraftFace,
  marker,
  recycle,
  tapeMaps,
  tapeScar,
  upArrows,
} from './cardboardTextures';
import { pizzaLidTexture } from './textures';

interface Dent {
  /** Centre on the undeformed surface, box-local metres. */
  at: Vector3;
  /** Direction it was pushed in (into the box). */
  push: Vector3;
  radius: number;
  depth: number;
}

interface BoxSpec {
  width: number;
  height: number;
  depth: number;
  /** How far the top flaps sag between the walls. */
  sag: number;
  /** How far the walls bow out under the load. */
  bulge: number;
  dents: Dent[];
  /** A crushed top corner, by sign of x and z. */
  crush?: [number, number];
}

/** Bends a point on the box: bowed walls, sagging flaps dipping at their seam, dents, a crushed corner. */
function deform(p: Vector3, spec: BoxSpec): void {
  const hw = spec.width / 2;
  const hh = spec.height / 2;
  const hd = spec.depth / 2;
  const ax = p.x / hw;
  const ay = p.y / hh;
  const az = p.z / hd;
  const wall = 1 - ay * ay;
  p.x += Math.sign(p.x) * spec.bulge * ax ** 6 * wall * (1 - az * az);
  p.z += Math.sign(p.z) * spec.bulge * az ** 6 * wall * (1 - ax * ax);
  if (ay > 0) {
    const top = ay ** 8;
    p.y -= top * (spec.sag * (1 - ax * ax) * (1 - az * az) * 1.0);
    p.y -= top * 0.0025 * Math.exp(-((p.z / 0.008) ** 2)) * (1 - ax ** 4);
  }
  for (const dent of spec.dents) {
    const d = p.distanceTo(dent.at);
    if (d < dent.radius) {
      p.addScaledVector(dent.push, (dent.depth * (1 + Math.cos((Math.PI * d) / dent.radius))) / 2);
    }
  }
  if (spec.crush) {
    const [cx, cz] = spec.crush;
    const corner = new Vector3(cx * hw, hh, cz * hd);
    const d = p.distanceTo(corner);
    const reach = 0.07;
    if (d < reach) {
      const k = (1 - d / reach) ** 2;
      const inward = new Vector3(-cx, -0.8, -cz).normalize();
      p.addScaledVector(inward, 0.016 * k + 0.0016 * Math.sin(d * 420) * k);
    }
  }
}

/** A corrugated box, its faces painted per side. Order: +x, -x, top, bottom, +z, -z. */
function cardboardBox(spec: BoxSpec, faces: Material[]): Mesh {
  const step = 0.01;
  const geometry = new BoxGeometry(
    spec.width,
    spec.height,
    spec.depth,
    Math.ceil(spec.width / step),
    Math.ceil(spec.height / step),
    Math.ceil(spec.depth / step),
  );
  const position = geometry.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    deform(p, spec);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return makeMesh(geometry, faces);
}

/**
 * A strip of packing tape along the top seam, over both end edges and a
 * hand's width down each end, wrinkled where it was smoothed on badly. One
 * end has lost its grip and lifts off the board.
 */
function tape(spec: BoxSpec, material: Material, drop: number, liftEnd: boolean, seed: number) {
  const hw = spec.width / 2;
  const hh = spec.height / 2;
  const width = 0.048;
  const length = 2 * drop + spec.width;
  const along = Math.ceil(length / 0.003);
  const across = 6;
  const creases = Array.from({ length: 7 }, (_, k) => ({
    s: ((k + 0.5 + Math.sin(seed + k * 2.3) * 0.4) / 7) * length,
    slant: Math.sin(seed * 1.7 + k) * 0.6,
  }));
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const base = new Vector3();
  const normal = new Vector3();
  for (let i = 0; i <= along; i++) {
    const s = (i / along) * length;
    for (let j = 0; j <= across; j++) {
      const t = (j / across - 0.5) * width;
      if (s < drop) {
        base.set(-hw, hh - (drop - s), t);
        normal.set(-1, 0, 0);
      } else if (s < drop + spec.width) {
        base.set(-hw + (s - drop), hh, t);
        normal.set(0, 1, 0);
      } else {
        base.set(hw, hh - (s - drop - spec.width), t);
        normal.set(1, 0, 0);
      }
      deform(base, spec);
      let lift = 0.0007;
      for (const crease of creases) {
        lift += 0.0009 * Math.exp(-(((s - crease.s - t * crease.slant) / 0.0022) ** 2));
      }
      if (liftEnd && s > length - 0.03) lift += 0.008 * ((s - (length - 0.03)) / 0.03) ** 2;
      base.addScaledVector(normal, lift);
      positions.push(base.x, base.y, base.z);
      uvs.push(s / length, j / across);
    }
  }
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j;
      const b = a + across + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return makeMesh(geometry, material, { castShadow: false });
}

function kraft(face: Face): MeshStandardMaterial {
  return new MeshStandardMaterial({ ...kraftFace(face), roughness: 0.93 });
}

/**
 * Moving boxes nobody unpacked, stacked under the notice board with a
 * pizza box on top: corrugated board with its flutes showing through,
 * scuffed edges, a crushed corner, packing tape and marker-pen labels.
 */
export function buildMovingBoxes(): Group {
  const group = new Group();
  const { map: tapeMap, alphaMap } = tapeMaps();
  const tapeMaterial = new MeshStandardMaterial({
    map: tapeMap,
    alphaMap,
    transparent: true,
    opacity: 0.88,
    roughness: 0.28,
  });

  const big: BoxSpec = {
    width: 0.55,
    height: 0.42,
    depth: 0.45,
    sag: 0.007,
    bulge: 0.008,
    crush: [-1, 1],
    dents: [
      {
        at: new Vector3(0.12, -0.06, 0.225),
        push: new Vector3(0, 0, -1),
        radius: 0.05,
        depth: 0.007,
      },
    ],
  };
  const mm = (m: number) => m * 1000;
  const bigFaces = [
    kraft({
      width: mm(big.depth),
      height: mm(big.height),
      seed: 11,
      draw: (ink) => {
        handhold(ink, ink.width / 2, 70, 110, 30);
        certificate(ink, 80, ink.height - 82, 52);
        recycle(ink, ink.width - 60, ink.height - 60, 18);
      },
    }),
    kraft({
      width: mm(big.depth),
      height: mm(big.height),
      seed: 12,
      tone: 0.96,
      draw: (ink) => handhold(ink, ink.width / 2, 70, 110, 30),
    }),
    kraft({
      width: mm(big.width),
      height: mm(big.depth),
      seed: 13,
      draw: (ink) => {
        flapSeam(ink, ink.height / 2);
        coffeeRing(ink, 80, 340, 40);
        crushedCorner(ink, 0, ink.height, 1, -1);
      },
    }),
    kraft({ width: mm(big.width), height: mm(big.depth), seed: 14, tone: 0.9 }),
    kraft({
      width: mm(big.width),
      height: mm(big.height),
      seed: 15,
      draw: (ink) => {
        upArrows(ink, ink.width - 96, 24, 70);
        marker(ink, 'BOOKS + CABLES', 70, 150, 64, -0.04);
        marker(ink, 'heavy!!', 120, 225, 46, 0.03);
        tapeScar(ink, 300, 300, 160, 46);
        crushedCorner(ink, 0, 0, 1, 1);
      },
    }),
    kraft({ width: mm(big.width), height: mm(big.height), seed: 16, tone: 0.94 }),
  ];
  const x = CORKBOARD.x - 0.2;
  const z = ROOM.backZ + 0.3;
  const bigBox = new Group();
  bigBox.add(cardboardBox(big, bigFaces), tape(big, tapeMaterial, 0.075, true, 3));
  group.add(place(bigBox, x, big.height / 2, z, [0, 0.08, 0]));

  const small: BoxSpec = {
    width: 0.42,
    height: 0.3,
    depth: 0.36,
    sag: 0.004,
    bulge: 0.005,
    dents: [
      {
        at: new Vector3(0.21, 0.04, -0.06),
        push: new Vector3(-1, 0, 0),
        radius: 0.04,
        depth: 0.006,
      },
    ],
  };
  const smallFaces = [
    kraft({
      width: mm(small.depth),
      height: mm(small.height),
      seed: 21,
      tone: 1.05,
      draw: (ink) => {
        upArrows(ink, 24, 24, 54);
        recycle(ink, ink.width - 50, ink.height - 46, 15);
      },
    }),
    kraft({ width: mm(small.depth), height: mm(small.height), seed: 22, tone: 1.02 }),
    kraft({
      width: mm(small.width),
      height: mm(small.depth),
      seed: 23,
      tone: 1.05,
      draw: (ink) => flapSeam(ink, ink.height / 2),
    }),
    kraft({ width: mm(small.width), height: mm(small.depth), seed: 24 }),
    kraft({
      width: mm(small.width),
      height: mm(small.height),
      seed: 25,
      tone: 1.05,
      draw: (ink) => {
        marker(ink, 'KITCHEN', 60, 110, 56, -0.02, true);
        marker(ink, 'desk stuff', 90, 190, 60, 0.05);
        tapeScar(ink, 40, 238, 120, 40);
      },
    }),
    kraft({ width: mm(small.width), height: mm(small.height), seed: 26, tone: 1.02 }),
  ];
  const smallBox = new Group();
  smallBox.add(cardboardBox(small, smallFaces), tape(small, tapeMaterial, 0.06, false, 9));
  group.add(
    place(smallBox, x + 0.05, big.height - 0.003 + small.height / 2, z + 0.02, [0, -0.12, 0]),
  );

  // The takeaway box on top: E-flute board, the cut edge of its lid showing along every side.
  const side = new MeshStandardMaterial({ map: fluteEdgeTexture(), roughness: 0.9 });
  const plain = new MeshStandardMaterial({ color: '#c9a778', roughness: 0.9 });
  const lidTop = big.height + small.height - 0.003;
  const lid = box(0.36, 0.035, 0.36, [side, side, plain, plain, side, side], { radius: 0.002 });
  group.add(place(lid, x + 0.02, lidTop + 0.0175, z + 0.04, [0, 0.35, 0]));
  const print = makeMesh(
    new PlaneGeometry(0.352, 0.352),
    new MeshStandardMaterial({ map: pizzaLidTexture(), roughness: 0.85 }),
    { castShadow: false },
  );
  group.add(place(print, x + 0.02, lidTop + 0.0358, z + 0.04, [-Math.PI / 2, 0, 0.35]));
  return group;
}
