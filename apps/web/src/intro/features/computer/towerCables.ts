import {
  CatmullRomCurve3,
  CurvePath,
  LineCurve3,
  QuadraticBezierCurve3,
  TubeGeometry,
  Vector3,
} from 'three';

import { type Batch } from './batch';
import { type TowerMaterials } from './towerMaterials';
import { ATX24, EPS, GPU, GPU_POWER, SHROUD_TOP, TRAY_X } from './towerSpec';

type Point = [number, number, number];

/** One sleeved wire, 3.8 mm across, at the 4.2 mm pin pitch of Mini-Fit plugs. */
const WIRE = 0.0019;
const PITCH = 0.0042;
const S45 = Math.SQRT1_2;

/** A single braided wire along `points`, with the braid scaled to its length. */
function wire(batch: Batch, m: TowerMaterials, points: Point[]): void {
  const curve = new CatmullRomCurve3(
    points.map(([x, y, z]) => new Vector3(x, y, z)),
    false,
    'centripetal',
  );
  const length = curve.getLength();
  const segments = Math.max(16, Math.round(length / 0.003));
  batch.add(m.sleeve, new TubeGeometry(curve, segments, WIRE, 7, false), 0, 0, 0, undefined, {
    uv: [length / 0.009, 1],
  });
}

/**
 * The 24-pin: two rows of twelve wires out of the plug, a turn toward the
 * front, a comb keeping them in line, and a second turn back through the
 * grommet in the tray. Wires on the outside of each bend swing wider.
 */
function atx(batch: Batch, m: TowerMaterials, face: number): void {
  const turn1 = { x: face - 0.01, z: ATX24.z + 0.008 };
  const turn2 = { x: face - 0.006, z: 0.0445 };
  for (let row = 0; row < 2; row++) {
    const z0 = ATX24.z + (row - 0.5) * PITCH;
    const r1 = turn1.z - z0;
    const x1 = turn1.x - r1;
    const r2 = turn2.x - x1;
    const z2 = turn2.z + r2;
    for (let i = 0; i < 12; i++) {
      const y = ATX24.y + (i - 5.5) * PITCH;
      wire(batch, m, [
        [face + 0.002, y, z0],
        [turn1.x, y, z0],
        [turn1.x - r1 * S45, y, turn1.z - r1 * S45],
        [x1, y, turn1.z],
        [x1, y, turn2.z],
        [turn2.x - r2 * S45, y, turn2.z + r2 * S45],
        [turn2.x, y, z2],
        [TRAY_X + 0.006, y, z2],
      ]);
    }
  }
  // A comb on the straight run, clipped across both rows.
  const midX = turn1.x - (turn1.z - ATX24.z);
  const combZ = (turn1.z + turn2.z) / 2;
  batch.box(m.abs, 0.0118, 12 * PITCH + 0.004, 0.0032, midX, ATX24.y, combZ, { radius: 0.0008 });
}

/**
 * A centreline from `start` through `corners` to `end`, straight runs joined
 * by rounded bends; `radii` gives each corner's bend radius.
 */
function roundedPath(
  start: Vector3,
  corners: Vector3[],
  end: Vector3,
  radii: number[],
): CurvePath<Vector3> {
  const path = new CurvePath<Vector3>();
  let from = start.clone();
  corners.forEach((corner, i) => {
    const r = radii[i] ?? 0;
    const next = corners[i + 1] ?? end;
    const into = corner.clone().sub(from).normalize();
    const out = next.clone().sub(corner).normalize();
    const bendStart = corner.clone().addScaledVector(into, -r);
    const bendEnd = corner.clone().addScaledVector(out, r);
    path.add(new LineCurve3(from, bendStart));
    path.add(new QuadraticBezierCurve3(bendStart, corner.clone(), bendEnd));
    from = bendEnd;
  });
  path.add(new LineCurve3(from, end.clone()));
  return path;
}

/**
 * Lays a flat bundle of wires along `path`: each wire keeps its place in the
 * bundle (offset `a` along the starting `normal`, `b` across it) through the
 * bends, so the wires on the outside of a bend run longer, like a real loom.
 */
function bundle(
  batch: Batch,
  m: TowerMaterials,
  path: CurvePath<Vector3>,
  normal: Vector3,
  offsets: [number, number][],
): void {
  const points = path.getSpacedPoints(Math.max(24, Math.round(path.getLength() / 0.004)));
  const n = normal.clone();
  const tangent = new Vector3();
  const previous = new Vector3();
  const axis = new Vector3();
  const across = new Vector3();
  const rails: Point[][] = offsets.map(() => []);
  points.forEach((p, i) => {
    const ahead = points[Math.min(i + 1, points.length - 1)] ?? p;
    const behind = points[Math.max(i - 1, 0)] ?? p;
    tangent.subVectors(ahead, behind).normalize();
    if (i > 0) {
      // Parallel transport: turn the normal by the same rotation as the tangent.
      axis.crossVectors(previous, tangent);
      const sin = axis.length();
      if (sin > 1e-6) n.applyAxisAngle(axis.divideScalar(sin), Math.asin(Math.min(sin, 1)));
    }
    previous.copy(tangent);
    across.crossVectors(tangent, n);
    offsets.forEach(([a, b], w) => {
      rails[w]?.push([
        p.x + n.x * a + across.x * b,
        p.y + n.y * a + across.y * b,
        p.z + n.z * a + across.z * b,
      ]);
    });
  });
  for (const rail of rails) wire(batch, m, rail);
}

/**
 * The card's two 8-pins: out of the plugs toward the glass, a turn forward
 * along the card's top edge, then a turn down in front of the card's end and
 * into the slot in the shroud. The rear plug's cable takes the outer lane so
 * the two never cross, and a comb holds all sixteen wires on the drop.
 */
function pcie(batch: Batch, m: TowerMaterials, face: number): void {
  const plugY = GPU.pcbY + (2 * PITCH + 0.0012) / 2;
  const up = new Vector3(0, 1, 0);
  const offsets: [number, number][] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) offsets.push([(row - 0.5) * PITCH, (col - 1.5) * PITCH]);
  }
  GPU_POWER.z.forEach((zc, i) => {
    const x = GPU_POWER.outX[i];
    const path = roundedPath(
      new Vector3(face + 0.002, plugY, zc),
      [new Vector3(x, plugY, zc), new Vector3(x, plugY, GPU_POWER.dropZ)],
      new Vector3(x, SHROUD_TOP - 0.03, GPU_POWER.dropZ),
      [0.013, 0.014],
    );
    bundle(batch, m, path, up, offsets);
  });
  // Combs across both cables on the drop: two rows deep, eight wires wide.
  const left = GPU_POWER.outX[0] - 1.5 * PITCH - 0.0034;
  const right = GPU_POWER.outX[1] + 1.5 * PITCH + 0.0034;
  for (const y of [0.198, 0.158]) {
    batch.box(
      m.abs,
      right - left,
      0.0034,
      2 * PITCH + 0.0044,
      (left + right) / 2,
      y,
      GPU_POWER.dropZ,
      {
        radius: 0.0008,
      },
    );
  }
}

/** CPU power: eight wires up from the plug over the top VRM and through the tray's top grommet. */
function eps(batch: Batch, m: TowerMaterials, face: number): void {
  const turn1 = { x: face - 0.005, y: EPS.y + 0.0075 };
  const turn2 = { x: face - 0.003, y: 0.4625 };
  for (let row = 0; row < 2; row++) {
    const y0 = EPS.y + (row - 0.5) * PITCH;
    const r1 = turn1.y - y0;
    const x1 = turn1.x - r1;
    const r2 = turn2.x - x1;
    const y2 = turn2.y + r2;
    for (let col = 0; col < 4; col++) {
      const z = EPS.z + (col - 1.5) * PITCH;
      wire(batch, m, [
        [face + 0.002, y0, z],
        [turn1.x, y0, z],
        [turn1.x - r1 * S45, turn1.y - r1 * S45, z],
        [x1, turn1.y, z],
        [x1, turn2.y, z],
        [turn2.x - r2 * S45, turn2.y + r2 * S45, z],
        [turn2.x, y2, z],
        [TRAY_X + 0.006, y2, z],
      ]);
    }
  }
}

export interface CableFaces {
  atxFace: number;
  epsFace: number;
  plugFace: number;
}

/** Individually sleeved power cables, each wire its own braided tube. */
export function buildCables(batch: Batch, m: TowerMaterials, faces: CableFaces): void {
  atx(batch, m, faces.atxFace);
  pcie(batch, m, faces.plugFace);
  eps(batch, m, faces.epsFace);
}
