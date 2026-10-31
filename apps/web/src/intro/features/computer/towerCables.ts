import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three';

import { type Batch } from './batch';
import { type TowerMaterials } from './towerMaterials';
import { ATX24, EPS, GPU, GPU_POWER, TRAY_X } from './towerSpec';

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
 * The card's two 8-pins: out of the plugs toward the glass, a turn down past
 * the card's face, a comb on each, and down through the cut-out in the shroud.
 */
function pcie(batch: Batch, m: TowerMaterials, face: number): void {
  const plugY = GPU.pcbY + (2 * PITCH + 0.0012) / 2;
  const turn = { x: face, y: plugY - 0.0108 };
  for (const zc of GPU_POWER.z) {
    for (let row = 0; row < 2; row++) {
      const y0 = plugY + (row - 0.5) * PITCH;
      const r = y0 - turn.y;
      const x = turn.x - r;
      for (let col = 0; col < 4; col++) {
        // Bunch the columns slightly as they drop toward the cut-out.
        const z = zc + (col - 1.5) * PITCH;
        const zLow = GPU_POWER.cutout.z + (zc - GPU_POWER.cutout.z) * 0.9 + (col - 1.5) * PITCH;
        wire(batch, m, [
          [face + 0.002, y0, z],
          [turn.x, y0, z],
          [turn.x - r * S45, turn.y + r * S45, z],
          [x, turn.y, z],
          [x, 0.19, z],
          [x, 0.15, zLow],
          [x, 0.1, zLow],
        ]);
      }
    }
    const combX = turn.x - (plugY - turn.y);
    batch.box(m.abs, 2 * PITCH + 0.0044, 0.0032, 4 * PITCH + 0.0036, combX, 0.196, zc, {
      radius: 0.0008,
    });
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
