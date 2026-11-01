import { MeshStandardMaterial, PlaneGeometry } from 'three';

import { type Batch } from './batch';
import { BOARD_HOLES } from './boardTexture';
import { motherboardTexture } from './textures';
import { type Led } from './towerLeds';
import { type TowerMaterials } from './towerMaterials';
import { ATX24, BOARD, BOARD_X, EPS, GPU, RAM, SOCKET } from './towerSpec';

/** Distance out from the board's face toward the glass. */
const out = (depth: number) => BOARD_X - depth;

/** The PCB itself: a textured face over a 1.6 mm board, held by nine screws. */
function pcb(batch: Batch, m: TowerMaterials): void {
  const length = BOARD.front - BOARD.back;
  const height = BOARD.top - BOARD.bottom;
  const centreZ = (BOARD.front + BOARD.back) / 2;
  const centreY = (BOARD.top + BOARD.bottom) / 2;
  batch.box(m.pcbEdge, 0.0016, height, length, BOARD_X + 0.0008, centreY, centreZ);
  const face = new MeshStandardMaterial({
    map: motherboardTexture(),
    roughness: 0.55,
    metalness: 0.1,
  });
  batch.add(face, new PlaneGeometry(length, height), BOARD_X - 0.0001, centreY, centreZ, [
    0,
    -Math.PI / 2,
    0,
  ]);
  for (const [z, y] of BOARD_HOLES) {
    // Pan head, slightly domed, with a cross recess.
    batch.cylinder(m.nickel, 0.0025, 0.0012, 'x', out(0.0006), y, z, {
      radiusTop: 0.0033,
      segments: 18,
    });
    batch.box(m.rubber, 0.0003, 0.0028, 0.0007, out(0.0013), y, z);
    batch.box(m.rubber, 0.0003, 0.0007, 0.0028, out(0.0013), y, z);
  }
}

/**
 * Rear I/O shroud and the VRM heatsinks round the socket: a satin cover with a
 * gunmetal inlay at the back, and a finned block along the top edge.
 */
function powerStage(batch: Batch, m: TowerMaterials): void {
  // I/O shroud over the rear ports and the left VRM.
  const shroudBack = BOARD.back - 0.001;
  const shroudFront = -0.174;
  const sz = (shroudBack + shroudFront) / 2;
  const sl = shroudFront - shroudBack;
  batch.box(m.cover, 0.034, 0.152, sl, out(0.017), 0.376, sz, { radius: 0.003, castShadow: true });
  // Gunmetal inlay on the face, with machined grooves.
  batch.box(m.gunmetal, 0.0016, 0.11, sl - 0.008, out(0.0347), 0.38, sz, { radius: 0.0006 });
  for (let i = 0; i < 7; i++) {
    batch.box(m.rubber, 0.0004, 0.0012, sl - 0.012, out(0.0356), 0.34 + i * 0.012, sz);
  }
  // A chamfered top on the shroud, where it steps down to the heatsink.
  batch.box(m.aluminium, 0.0009, 0.0016, sl - 0.004, out(0.0346), 0.4508, sz);

  // Top VRM heatsink: a gunmetal base with a row of fins standing off it.
  const back = shroudFront + 0.002;
  const front = -0.048;
  const hz = (back + front) / 2;
  batch.box(m.gunmetal, 0.012, 0.03, front - back, out(0.006), 0.425, hz, { radius: 0.0015 });
  const fins = 17;
  for (let i = 0; i < fins; i++) {
    const z = back + 0.003 + (i * (front - back - 0.006)) / (fins - 1);
    batch.box(m.anodised, 0.016, 0.028, 0.0012, out(0.02), 0.425, z, { castShadow: true });
  }
  // A brushed cap tying the fins together at the front end.
  batch.box(m.aluminium, 0.018, 0.031, 0.002, out(0.0195), 0.425, front + 0.001, {
    radius: 0.0006,
  });
  // A heatpipe running from the top heatsink into the shroud.
  batch.cylinder(m.nickel, 0.0024, front - back + 0.01, 'z', out(0.0135), 0.4395, hz - 0.005, {
    segments: 12,
  });

  // Left VRM heatsink, stepping out of the I/O shroud beside the socket: a
  // gunmetal block with deep horizontal fins, so it reads past the rear fan.
  const vrmBack = shroudFront - 0.001;
  const vrmFront = -0.138;
  const vz = (vrmBack + vrmFront) / 2;
  const vl = vrmFront - vrmBack;
  batch.box(m.gunmetal, 0.01, 0.09, vl, out(0.005), 0.36, vz, { radius: 0.0015 });
  for (let i = 0; i < 12; i++) {
    batch.box(m.anodised, 0.014, 0.0014, vl - 0.002, out(0.016), 0.319 + i * 0.0074, vz, {
      castShadow: true,
    });
  }
  batch.box(m.aluminium, 0.016, 0.09, 0.0018, out(0.016), 0.36, vrmFront + 0.0009, {
    radius: 0.0005,
  });

  // Solid capacitors and chokes peeking out between the socket and the RAM.
  for (const y of [0.338, 0.35, 0.378, 0.39]) {
    batch.cylinder(m.abs, 0.0038, 0.0072, 'x', out(0.0036), y, -0.046, { segments: 14 });
    batch.cylinder(m.aluminium, 0.0036, 0.0006, 'x', out(0.0075), y, -0.046, { segments: 14 });
  }
  for (const z of [-0.132, -0.112]) {
    batch.box(m.abs, 0.006, 0.01, 0.01, out(0.003), 0.31, z, { radius: 0.0012 });
  }
}

/**
 * Four DIMM slots and their sticks, with heatspreaders and a frosted light bar
 * along the top; each stick's bar has its own LED, so they can light in turn.
 */
function memory(batch: Batch, m: TowerMaterials, leds: Led[]): void {
  const length = RAM.top - RAM.bottom;
  const y = (RAM.top + RAM.bottom) / 2;
  for (const [i, led] of leds.entries()) {
    const z = RAM.firstZ + i * RAM.pitch;
    // Slot, with its latches at both ends.
    batch.box(m.abs, 0.007, length + 0.01, 0.0062, out(0.0035), y, z);
    batch.box(m.cover, 0.009, 0.006, 0.0066, out(0.0045), RAM.top + 0.006, z, { radius: 0.001 });
    batch.box(m.cover, 0.009, 0.006, 0.0066, out(0.0045), RAM.bottom - 0.006, z, {
      radius: 0.001,
    });
    // PCB edge showing between the two spreader halves.
    batch.box(m.pcbEdge, 0.032, length - 0.002, 0.0013, out(0.022), y, z);
    // Heatspreader: dark anodised halves with a brushed band near the top.
    batch.box(m.anodised, 0.033, length, 0.0066, out(0.0235), y, z, {
      radius: 0.0007,
      castShadow: true,
    });
    batch.box(m.aluminium, 0.0035, length - 0.002, 0.0068, out(0.037), y, z, { radius: 0.0005 });
    // Light bar: a frosted diffuser along the exposed edge.
    batch.box(led.material, 0.0032, length - 0.006, 0.0052, out(0.0404), y, z, {
      radius: 0.0012,
    });
  }
}

/** M.2 and chipset heatsinks, the second x16 slot, headers and SATA ports. */
function lowerBoard(batch: Batch, m: TowerMaterials): void {
  // M.2 heatsink between the socket and the graphics card.
  const m2y = 0.288;
  batch.box(m.gunmetal, 0.008, 0.024, 0.098, out(0.004), m2y, -0.124, { radius: 0.0012 });
  for (let i = 0; i < 4; i++) {
    batch.box(m.rubber, 0.0004, 0.0013, 0.09, out(0.0082), m2y - 0.0075 + i * 0.005, -0.124);
  }
  batch.box(m.aluminium, 0.0006, 0.005, 0.03, out(0.0083), m2y, -0.155, { radius: 0.0002 });

  // x16 slots: the top one under the card, the second just visible below it.
  for (const y of [GPU.pcbY, 0.178]) {
    batch.box(m.abs, 0.0095, 0.0072, 0.089, out(0.0047), y, -0.1055);
    batch.box(m.zinc, 0.0099, 0.0084, 0.07, out(0.0049), y, -0.116, { radius: 0.0004 });
    batch.box(m.abs, 0.01, 0.0072, 0.007, out(0.005), y, -0.057);
  }

  // Chipset cover over the front lower corner, under the card: a satin
  // shroud with a raised gunmetal plate, a brushed inlay and a fine groove.
  const chipZ = -0.012;
  const chipY = 0.18;
  batch.box(m.cover, 0.007, 0.046, 0.06, out(0.0035), chipY, chipZ, { radius: 0.002 });
  batch.box(m.gunmetal, 0.004, 0.036, 0.048, out(0.009), chipY, chipZ + 0.004, {
    radius: 0.0015,
  });
  batch.box(m.aluminium, 0.0008, 0.022, 0.034, out(0.0114), chipY, chipZ + 0.004, {
    radius: 0.0004,
  });
  batch.box(m.rubber, 0.0004, 0.0009, 0.04, out(0.0114), chipY - 0.014, chipZ + 0.004);

  // Right-angled SATA ports on the front edge, stacked in pairs.
  for (const y of [0.17, 0.179, 0.192, 0.201]) {
    batch.box(m.abs, 0.0095, 0.0075, 0.0065, out(0.0048), y, BOARD.front - 0.0032, {
      radius: 0.0005,
    });
    batch.box(m.rubber, 0.0062, 0.0016, 0.001, out(0.005), y, BOARD.front + 0.0001);
  }
  // Pin headers along the bottom edge, just above the shroud.
  for (const z of [-0.18, -0.13, -0.088, -0.035, 0.01]) {
    batch.box(m.abs, 0.0028, 0.0058, 0.016, out(0.0014), BOARD.bottom + 0.0055, z);
    batch.box(m.gold, 0.006, 0.0006, 0.013, out(0.005), BOARD.bottom + 0.0055, z);
  }
  // Fan and pump headers along the top edge.
  for (const z of [-0.026, 0.0]) {
    batch.box(m.abs, 0.006, 0.0026, 0.01, out(0.003), BOARD.top - 0.0045, z);
  }
  // Coin cell.
  batch.cylinder(m.nickel, 0.01, 0.0032, 'x', out(0.0016), 0.163, -0.075, { segments: 28 });
}

/** A socket on the board with its plug in: a housing, the plug body, and a latch. */
function powerSocket(
  batch: Batch,
  m: TowerMaterials,
  y: number,
  z: number,
  pinsY: number,
  pinsZ: number,
): number {
  const h = pinsY * 0.0042 + 0.0012;
  const w = pinsZ * 0.0042 + 0.0012;
  batch.box(m.abs, 0.012, h, w, out(0.006), y, z, { radius: 0.0004 });
  batch.box(m.cover, 0.0065, h - 0.0006, w - 0.0006, out(0.0152), y, z, { radius: 0.0005 });
  batch.box(m.cover, 0.004, 0.0028, 0.0026, out(0.0118), y + h / 2 + 0.0008, z);
  return out(0.0185);
}

export interface BoardParts {
  /** Where the 24-pin and CPU-power plugs end, for the cables to leave from. */
  atxFace: number;
  epsFace: number;
}

/** The motherboard and what sits on it, apart from the CPU cooler. */
export function buildBoard(batch: Batch, m: TowerMaterials, ram: Led[]): BoardParts {
  pcb(batch, m);
  powerStage(batch, m);
  memory(batch, m, ram);
  lowerBoard(batch, m);
  const atxFace = powerSocket(batch, m, ATX24.y, ATX24.z, 12, 2);
  const epsFace = powerSocket(batch, m, EPS.y, EPS.z, 2, 4);
  // A socket on the board's pin side: the CPU socket, seen at its corners
  // round the pump's mounting plate.
  batch.box(m.zinc, 0.003, 0.05, 0.05, out(0.0015), SOCKET.y, SOCKET.z, { radius: 0.0008 });
  return { atxFace, epsFace };
}
