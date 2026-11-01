import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  type Material,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';

import { makeMesh, place } from '@/intro/shared/render/meshes';
import { normalTexture } from '@/intro/shared/textures/canvas';

import { smoothstep } from './chairParts';
import { drape, folds } from './cloth';
import { fabric } from './fabric';
import { softTube } from './softTube';

/** Height of the top of the backrest it hangs on, in the backrest's own space. */
export interface HoodieFit {
  top: number;
  /** Width of the backrest across its top, and its depth front to back. */
  width: number;
  depth: number;
}

const COLOR: [number, number, number] = [118, 119, 118];
const EDGE = 0.04;
const SIDE_DROP: [number, number] = [0.07, 0.08];
const BACK_DROP = 0.46;
const FRONT_DROP = 0.03;
const DENSITY = 140;
/** Depth of the ribbed band at the hem. */
const BAND = 0.065;

/** 1x1 rib knit: tight vertical cords, eight to a tile. UVs are in tiles of 2.4 cm. */
function ribMaterial(): MeshStandardMaterial {
  const size = 128;
  const field = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const rib = Math.abs(Math.sin((x / size) * Math.PI * 8));
      field[y * size + x] = rib ** 0.6 + 0.08 * Math.sin((y / size) * Math.PI * 32);
    }
  }
  const material = fabric({ color: COLOR, seed: 84, repeat: [1, 1], creases: 2, sheen: 0.4 });
  material.normalMap = normalTexture(field, size, 2.2, { repeat: [1, 1] });
  return material;
}

/**
 * The ribbed band round the hem, laid over the bottom of the hanging body
 * and rolled under its edge. Built from the body's own outside surface so
 * it follows every fold; `outside` is that surface, row by row from the hem.
 */
function hemBand(outside: Vector3[], nu: number, rows: number, rowStep: number, rib: Material) {
  const at = (i: number, j: number) =>
    outside[Math.min(rows - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))] ??
    new Vector3();
  const positions: number[] = [];
  const uvs: number[] = [];
  const du = new Vector3();
  const dv = new Vector3();
  const n = new Vector3();
  const p = new Vector3();
  // Row 0 is the lip rolled under the hem; rows 1.. lie on the body.
  for (let r = 0; r <= rows; r++) {
    const j = Math.max(0, r - 1);
    let across = 0;
    for (let i = 0; i < nu; i++) {
      du.subVectors(at(i + 1, j), at(i - 1, j));
      dv.subVectors(at(i, j + 1), at(i, j - 1)).normalize();
      n.crossVectors(dv, du).normalize();
      p.copy(at(i, j));
      if (r === 0) p.addScaledVector(dv, -0.004).addScaledVector(n, -0.001);
      else p.addScaledVector(n, r === rows ? 0.0012 : 0.0028);
      positions.push(p.x, p.y, p.z);
      if (i > 0) across += at(i, j).distanceTo(at(i - 1, j));
      uvs.push(across / 0.024, (r * rowStep) / 0.024);
    }
  }
  const index: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < nu - 1; i++) {
      const a = r * nu + i;
      const b = a + 1;
      const c = a + nu;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return makeMesh(geometry, rib);
}

/**
 * A sleeve hanging down the back of the chair, coming out from under the
 * fold of the body: tapering to a ribbed cuff, squashed flat against the
 * cloth beneath, the jersey bunching unevenly where it has slid down.
 */
function sleeve(points: Vector3[], material: Material, seed: number) {
  const cuff = 0.065;
  return makeMesh(
    softTube(points, {
      radius: (u) => (0.041 - 0.013 * u) * (0.45 + 0.55 * smoothstep(0, 0.12, u)),
      flatten: 0.34,
      normal: new Vector3(0, 0, -1),
      closeStart: true,
      closeEnd: true,
      ripple: (u, angle, length) => {
        const s = u * length;
        if (s > length - cuff) return -0.2 + 0.05 * Math.cos(angle * 18);
        const stack = smoothstep(0.4, 0.95, u);
        return (
          stack * 0.09 * Math.sin(s * 118 + 0.9 * Math.sin(s * 37 + seed) + Math.cos(angle) * 1.4) +
          0.04 * Math.sin(s * 53 + seed * 2.1 + angle * 2) +
          0.025 * Math.sin(s * 21 + angle + seed)
        );
      },
      segments: 110,
    }),
    material,
  );
}

/** Outline of the hood folded flat, in metres: neck seam on top, the face opening down the left. */
function hoodOutline(): Vector2[] {
  const shape = new Shape();
  shape.moveTo(-0.1, 0.12);
  shape.lineTo(0.06, 0.13);
  shape.bezierCurveTo(0.15, 0.1, 0.155, -0.05, 0.05, -0.16);
  shape.quadraticCurveTo(0, -0.19, -0.04, -0.15);
  shape.lineTo(-0.1, 0.12);
  return shape.getPoints(24);
}

/** Distance from `centre` to the outline along the direction `angle`. */
function reach(outline: Vector2[], centre: Vector2, angle: number): number {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let best = 0;
  for (let k = 0; k < outline.length; k++) {
    const a = outline[k];
    const b = outline[(k + 1) % outline.length];
    if (!a || !b) continue;
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const det = dx * -ey + dy * ex;
    if (Math.abs(det) < 1e-9) continue;
    const ax = a.x - centre.x;
    const ay = a.y - centre.y;
    const t = (ax * -ey + ay * ex) / det;
    const s = (dx * ay - dy * ax) / det;
    if (t > 0 && s >= 0 && s <= 1) best = Math.max(best, t);
  }
  return best;
}

/**
 * The hood lying folded over the hanging body: two layers of jersey puffed
 * a little apart, crumpled, its crown rounded and its face opening a
 * straight edge finished with a rolled hem and two eyelets.
 */
function hood(material: Material, trim: MeshStandardMaterial) {
  const group = new Group();
  const outline = hoodOutline();
  const centre = new Vector2(0.025, -0.01);
  const geometry = new SphereGeometry(1, 48, 32);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const crumple = folds(31);
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const flat = Math.hypot(p.x, p.y);
    const angle = Math.atan2(p.y, p.x);
    const r = reach(outline, centre, angle) * flat ** 0.35;
    const x = centre.x + Math.cos(angle) * r;
    const y = centre.y + Math.sin(angle) * r;
    // Puffed out away from the chair (-z), nearly flat where it lies on the body.
    let z = p.z * (p.z < 0 ? 0.02 : 0.005);
    if (p.z < 0) z += 0.006 * crumple(x * 3.5, y * 3.5) * flat ** 0.5 * (1 - flat ** 8);
    position.setXYZ(i, x, y, z);
    // Flat-lay UVs in metres, so the knit runs straight instead of pinching to the poles.
    uv.setXY(i, x, y);
  }
  geometry.computeVertexNormals();
  group.add(makeMesh(geometry, material));

  // Rolled hem down the face opening, just inside the edge.
  const hem = [new Vector2(-0.094, 0.116), new Vector2(-0.07, 0.0), new Vector2(-0.038, -0.145)];
  group.add(
    makeMesh(
      softTube(
        hem.map((v) => new Vector3(v.x, v.y, -0.004)),
        {
          radius: () => 0.0075,
          flatten: 0.7,
          ripple: (u, angle, length) => 0.08 * Math.sin(u * length * 90 + angle),
          closeStart: true,
          closeEnd: true,
          segments: 40,
          radialSegments: 12,
        },
      ),
      material,
    ),
  );
  for (const [x, y] of [
    [-0.088, 0.09],
    [-0.083, 0.07],
  ] as const) {
    const eyelet = makeMesh(new TorusGeometry(0.004, 0.0013, 8, 16), trim, { castShadow: false });
    group.add(place(eyelet, x, y, -0.011));
  }
  return group;
}

/** A flat cotton drawstring with a metal aglet, hanging slack. */
function drawstring(points: Vector3[], cord: Material, aglet: Material) {
  const group = new Group();
  group.add(
    makeMesh(
      softTube(points, {
        radius: () => 0.0042,
        flatten: 0.4,
        normal: new Vector3(0, 0, -1),
        radialSegments: 8,
        segments: 48,
      }),
      cord,
      { castShadow: false },
    ),
  );
  const end = points[points.length - 1] ?? new Vector3();
  const before = points[points.length - 2] ?? end;
  const tip = makeMesh(new CylinderGeometry(0.0026, 0.0026, 0.022, 10), aglet, {
    castShadow: false,
  });
  tip.position.copy(end).addScaledVector(end.clone().sub(before).normalize(), 0.011);
  tip.lookAt(before);
  tip.rotateX(Math.PI / 2);
  group.add(tip);
  return group;
}

/**
 * A grey marl hoodie slung over the chair back when it got too warm: the
 * body folded over the top and hanging down behind with its ribbed hem, a
 * sleeve hanging down each side (one has slid off the edge), the hood
 * folded flat in between and its drawstrings trailing. Built in the
 * backrest's own space, which faces +z.
 */
export function buildHoodie({ top, width, depth }: HoodieFit): Group {
  const group = new Group();
  group.name = 'hoodie';
  const jersey = fabric({ color: COLOR, seed: 81, repeat: [0.9, 1.2], creases: 5, sheen: 0.45 });
  const fleece = fabric({ color: [168, 166, 160], seed: 82, repeat: [0.9, 1.2], sheen: 0.6 });
  const sleeves = fabric({ color: COLOR, seed: 83, repeat: [2.4, 1], creases: 5, sheen: 0.45 });

  const flatWidth = width - 2 * EDGE;
  const flatLength = depth - 2 * EDGE;
  const body = drape({
    width: flatWidth,
    length: flatLength,
    edge: EDGE,
    sideDrop: SIDE_DROP,
    footDrop: BACK_DROP,
    headDrop: FRONT_DROP,
    thickness: 0.006,
    puff: 0,
    wrinkle: 0.006,
    creases: 6,
    hang: 0.016,
    flare: 0.03,
    clearance: 0.01,
    seed: 19,
    density: DENSITY,
  });
  group.add(place(makeMesh(body.geometry, [jersey, fleece]), 0, top, 0));

  // The drape's outside surface comes first, row by row from the hanging hem.
  const span = flatWidth + SIDE_DROP[0] + SIDE_DROP[1];
  const along = flatLength + BACK_DROP + FRONT_DROP;
  const nu = Math.max(8, Math.round(span * DENSITY));
  const nv = Math.max(4, Math.round(along * DENSITY));
  const rowStep = along / (nv - 1);
  const rows = Math.ceil(BAND / rowStep) + 1;
  const position = body.geometry.getAttribute('position');
  const outside: Vector3[] = [];
  for (let k = 0; k < nu * (rows + 1); k++) {
    outside.push(new Vector3().fromBufferAttribute(position, k));
  }
  group.add(place(hemBand(outside, nu, rows, rowStep, ribMaterial()), 0, top, 0));

  // Everything else lies on the hanging body, behind the backrest.
  const back = -depth / 2 - 0.03;
  group.add(
    sleeve(
      [
        new Vector3(-0.11, top - 0.04, back + 0.006),
        new Vector3(-0.142, top - 0.15, back - 0.016),
        new Vector3(-0.138, top - 0.3, back - 0.02),
        new Vector3(-0.122, top - 0.41, back - 0.022),
        new Vector3(-0.116, top - 0.46, back - 0.022),
      ],
      sleeves,
      1,
    ),
  );
  group.add(
    sleeve(
      [
        new Vector3(0.13, top - 0.035, back + 0.006),
        new Vector3(0.24, top - 0.1, back + 0.004),
        new Vector3(0.32, top - 0.22, -0.03),
        new Vector3(0.33, top - 0.36, -0.01),
        new Vector3(0.32, top - 0.45, 0),
      ],
      sleeves,
      4,
    ),
  );
  const trim = new MeshStandardMaterial({ color: '#8f8e8a', roughness: 0.35, metalness: 0.85 });
  const hoodY = top - 0.16;
  group.add(place(hood(jersey, trim), 0.01, hoodY, back, [0, 0, 0.04]));

  const cord = new MeshStandardMaterial({ color: '#7f7b72', roughness: 0.95 });
  for (const [x, y, sway] of [
    [-0.078, hoodY + 0.09, -0.012],
    [-0.073, hoodY + 0.07, 0.014],
  ] as const) {
    group.add(
      drawstring(
        [
          new Vector3(x, y, back - 0.013),
          new Vector3(x + sway * 0.6, y - 0.04, back - 0.017),
          new Vector3(x - sway * 0.3, y - 0.1, back - 0.02),
          new Vector3(x + sway * 1.1, y - 0.16, back - 0.019),
          new Vector3(x + sway * 1.6, y - 0.21, back - 0.013),
        ],
        cord,
        trim,
      ),
    );
  }
  return group;
}
