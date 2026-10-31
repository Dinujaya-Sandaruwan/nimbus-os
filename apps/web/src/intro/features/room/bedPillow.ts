import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  type Material,
  TubeGeometry,
  Vector3,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';

import { creaseField, folds } from './cloth';

export interface PillowOptions {
  /** Size of the case laid flat: across, front to back, and stuffed height. */
  width: number;
  depth: number;
  height: number;
  seed: number;
  /** Hollow pressed in by a head: where on the top (-1..1 across and back) and how deep (0-1). */
  dent?: { u: number; v: number; depth: number };
  /** How flat the underside is pressed against what it lies on (0 round, 1 flat). */
  flatten?: number;
  /** Curls the back of the pillow up by this angle, as when propped against a headboard. */
  lean?: number;
  /** Radius of the piping cord sewn round the seam; 0 for a plain seam. */
  piping?: number;
}

const U = 46;
const V = 34;

/**
 * A stuffed pillow: two faces of cloth sewn together round the edge. The
 * stuffing bulges the middle and pulls the sides in, so the corners stick
 * out as thin ears; the top carries soft lumps, creases and an optional
 * head-shaped hollow, the underside is pressed flat, a piped seam runs
 * round the edge, and the whole pillow can curl up against a headboard.
 */
export function pillow(material: Material, options: PillowOptions): Group {
  const { width, depth, height, seed, dent, flatten = 0.5, lean = 0, piping = 0.004 } = options;
  const lumps = folds(seed);
  const wobble = folds(seed + 1);
  const pressed = creaseField(seed + 2, 9, width * 0.8, depth * 0.8, height * 0.05);

  /** Where a point (u, v) of the case lies in plan: the edges pulled in between the corners. */
  const plan = (u: number, v: number): [number, number] => [
    u * (width / 2) * (1 - 0.06 * (1 - v * v)),
    v * (depth / 2) * (1 - 0.09 * (1 - u * u)),
  ];
  /** Height of the seam above the middle plane: it wanders a little. */
  const seamLift = (u: number, v: number) => wobble(u * 2, v * 2) * height * 0.05;
  /** Stuffing, 1 in the middle and 0 at the seam. */
  const fill = (u: number, v: number) =>
    (1 - Math.abs(u) ** 3) ** 0.55 * (1 - Math.abs(v) ** 3) ** 0.55;

  const bend = (p: Vector3) => {
    if (lean <= 0) return p;
    // Curl round an axis across the pillow, starting a little behind the middle.
    const start = -depth * 0.05;
    const reach = depth / 2 - start;
    if (p.z <= start) return p;
    const radius = reach / lean;
    const a = (p.z - start) / radius;
    const r = radius - p.y;
    return p.set(p.x, radius - r * Math.cos(a), start + r * Math.sin(a));
  };

  const face = (top: boolean): BufferGeometry => {
    const positions: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= V; j++) {
      // Bunch the rows towards the seam, where the shape changes fastest.
      const v = Math.sin(((j / V) * 2 - 1) * (Math.PI / 2));
      for (let i = 0; i <= U; i++) {
        const u = Math.sin(((i / U) * 2 - 1) * (Math.PI / 2));
        const [x, z] = plan(u, v);
        const f = fill(u, v);
        let y = seamLift(u, v);
        if (top) {
          let h = f * (1 + lumps(u * 2.2, v * 2.2) * 0.08);
          if (dent) {
            const d = Math.exp(-(((u - dent.u) / 0.45) ** 2 + ((v - dent.v) / 0.55) ** 2));
            const rim = Math.exp(-(((u - dent.u) / 0.75) ** 2 + ((v - dent.v) / 0.9) ** 2));
            h *= 1 - dent.depth * d + 0.08 * (rim - d);
          }
          y += (height / 2) * h + pressed(x, z) * f;
          // Fine tension ripples running in from the seam near the corners.
          const ear = (Math.abs(u) * Math.abs(v)) ** 3;
          y += Math.sin((u * 0.6 + v) * 34) * height * 0.025 * ear * (1 - f);
        } else {
          y -= (height / 2) * Math.min(f, 1 - flatten * 0.45) * (1 + lumps(u + 5, v) * 0.05);
        }
        const p = bend(new Vector3(x, y, z));
        positions.push(p.x, p.y, p.z);
        uv.push((u + 1) / 2, (v + 1) / 2);
      }
    }
    for (let j = 0; j < V; j++) {
      for (let i = 0; i < U; i++) {
        const a = j * (U + 1) + i;
        const b = a + U + 1;
        if (top) index.push(a, b, a + 1, b, b + 1, a + 1);
        else index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };

  const group = new Group();
  group.add(makeMesh(face(true), material), makeMesh(face(false), material));

  if (piping > 0) {
    const points: Vector3[] = [];
    const steps = 30;
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    corners.forEach(([u0, v0], c) => {
      const [u1, v1] = corners[(c + 1) % 4] ?? [u0, v0];
      for (let k = 0; k < steps; k++) {
        const u = u0 + ((u1 - u0) * k) / steps;
        const v = v0 + ((v1 - v0) * k) / steps;
        const [x, z] = plan(u, v);
        points.push(bend(new Vector3(x, seamLift(u, v), z)));
      }
    });
    const curve = new CatmullRomCurve3(points, true, 'centripetal');
    group.add(
      makeMesh(new TubeGeometry(curve, steps * 8, piping, 6, true), material, {
        castShadow: false,
      }),
    );
  }
  return group;
}
