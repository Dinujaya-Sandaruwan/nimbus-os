import { BoxGeometry, MeshStandardMaterial, PlaneGeometry, TorusGeometry } from 'three';

import { type Batch } from './batch';
import { extrude, plateShape } from './shapes';
import { backplateTexture, gpuSideTexture } from './textures';
import { type Led } from './towerLeds';
import { type TowerMaterials } from './towerMaterials';
import { GPU, GPU_POWER, SHROUD_TOP } from './towerSpec';

/** The card's far edge stops short of the board's slot latch. */
const SLOT_X = 0.074;
const EDGE = GPU.edgeX;
const LENGTH = GPU.front - GPU.back;
const MID_Z = (GPU.front + GPU.back) / 2;
const WIDTH = SLOT_X - EDGE;
const MID_X = (SLOT_X + EDGE) / 2;
/** Top of the cooler, just under the PCB. */
const COOLER_TOP = GPU.pcbY - 0.0015;
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0];
/** Where the three fans sit along the card. */
const FAN_Z = [-0.15, -0.059, 0.032];
const FAN_R = 0.041;

/** The fan side, facing down at the shroud: a plate with three fans in it. */
function fanSide(batch: Batch, m: TowerMaterials): void {
  const y = GPU.bottomY + 0.002;
  const holes = FAN_Z.map((z) => ({ x: 0, y: -(z - MID_Z), r: FAN_R }));
  batch.add(
    m.cover,
    extrude(plateShape(WIDTH, LENGTH, 0.006, holes), 0.004, 0.001, 40),
    MID_X,
    y,
    MID_Z,
    FLAT,
  );
  for (const z of FAN_Z) {
    batch.cylinder(m.abs, 0.0125, 0.008, 'y', MID_X, y + 0.006, z, { segments: 28 });
    for (let i = 0; i < 11; i++) {
      const angle = (i / 11) * Math.PI * 2;
      const r = 0.0125 + 0.014;
      const blade = new BoxGeometry(0.028, 0.0008, 0.012).rotateX(0.5).rotateY(-angle);
      batch.add(m.abs, blade, MID_X + Math.cos(angle) * r, y + 0.006, z + Math.sin(angle) * r);
    }
  }
}

/** A heatpipe hairpin on the side: two straight runs joined by a bend. */
function hairpin(batch: Batch, m: TowerMaterials, y: number, from: number, to: number): void {
  const bendR = 0.0045;
  const x = EDGE + 0.0018;
  const forward = to > from;
  for (const dy of [-bendR, bendR]) {
    batch.cylinder(m.nickel, 0.0026, Math.abs(to - from), 'z', x, y + dy, (from + to) / 2, {
      segments: 12,
    });
  }
  const bend = new TorusGeometry(bendR, 0.0026, 10, 16, Math.PI).rotateZ(-Math.PI / 2);
  bend.rotateY(forward ? -Math.PI / 2 : Math.PI / 2);
  batch.add(m.nickel, bend, x, y, to);
}

/**
 * The cooler as seen through the glass: a shroud frame round an exposed fin
 * stack, a gunmetal name plate in the middle, heatpipe hairpins in the open
 * windows either side, and an RGB light strip along the bottom.
 */
function coolerSide(batch: Batch, m: TowerMaterials, led: Led): void {
  const finsBottom = GPU.bottomY + 0.004;
  const finHeight = COOLER_TOP - finsBottom;
  batch.box(
    m.fins,
    WIDTH - 0.004,
    finHeight,
    LENGTH - 0.004,
    MID_X + 0.002,
    finsBottom + finHeight / 2,
    MID_Z,
    {
      uv: [LENGTH / 0.0022, 1],
    },
  );
  // Shroud frame: bottom and top bands, and both end caps.
  const face = EDGE - 0.001;
  batch.box(m.cover, 0.006, 0.012, LENGTH, face + 0.003, GPU.bottomY + 0.006, MID_Z, {
    radius: 0.0015,
    castShadow: true,
  });
  batch.box(m.cover, 0.006, 0.006, LENGTH, face + 0.003, COOLER_TOP - 0.003, MID_Z, {
    radius: 0.0012,
  });
  const height = COOLER_TOP - GPU.bottomY;
  const midY = GPU.bottomY + height / 2;
  batch.box(m.cover, WIDTH + 0.001, height, 0.016, MID_X, midY, GPU.back + 0.008, {
    radius: 0.0015,
  });
  batch.box(m.cover, WIDTH + 0.001, height, 0.016, MID_X, midY, GPU.front - 0.008, {
    radius: 0.002,
  });
  // A brushed strip across the front end.
  batch.box(m.aluminium, WIDTH - 0.01, 0.003, 0.0008, MID_X, midY, GPU.front + 0.0001);

  // Name plate.
  const plateBack = -0.16;
  const plateFront = 0.0;
  const plateZ = (plateBack + plateFront) / 2;
  const plateH = height - 0.018;
  batch.box(
    m.gunmetal,
    0.005,
    plateH,
    plateFront - plateBack,
    face + 0.0025,
    midY + 0.0015,
    plateZ,
    { radius: 0.001 },
  );
  const name = new MeshStandardMaterial({
    map: gpuSideTexture(),
    roughness: 0.34,
    metalness: 0.75,
  });
  batch.add(
    name,
    new PlaneGeometry(plateFront - plateBack - 0.002, plateH - 0.002),
    face - 0.0001,
    midY + 0.0015,
    plateZ,
    [0, -Math.PI / 2, 0],
  );

  // Heatpipe hairpins in the windows either side of the plate.
  for (const y of [finsBottom + 0.016, finsBottom + 0.033]) {
    hairpin(batch, m, y, plateFront, GPU.front - 0.022);
    hairpin(batch, m, y, plateBack, GPU.back + 0.024);
  }

  // A frosted light strip along the bottom band, 3 mm tall so it reads through the glass.
  batch.box(
    led.material,
    0.0012,
    0.0032,
    plateFront - plateBack,
    face - 0.0003,
    GPU.bottomY + 0.0075,
    plateZ,
  );
}

/** PCB, backplate and the two 8-pin sockets on the card's edge. */
function board(batch: Batch, m: TowerMaterials): number {
  batch.box(
    m.pcbEdge,
    WIDTH + 0.006,
    0.0016,
    0.254,
    MID_X + 0.003,
    GPU.pcbY - 0.0007,
    GPU.back + 0.129,
  );
  const top = GPU.pcbY + 0.0024;
  batch.box(m.anodised, WIDTH + 0.0005, 0.0022, LENGTH, MID_X, top - 0.0011, MID_Z, {
    radius: 0.0008,
  });
  const plate = new MeshStandardMaterial({
    map: backplateTexture(),
    roughness: 0.42,
    metalness: 0.7,
  });
  const geometry = new PlaneGeometry(LENGTH - 0.002, WIDTH - 0.0015)
    .rotateX(-Math.PI / 2)
    .rotateY(-Math.PI / 2);
  batch.add(plate, geometry, MID_X, top + 0.0001, MID_Z);

  // 8-pin sockets on the PCB at the glass edge, plugged in.
  const h = 2 * 0.0042 + 0.0012;
  const w = 4 * 0.0042 + 0.0012;
  for (const z of GPU_POWER.z) {
    batch.box(m.abs, 0.013, h, w, EDGE + 0.0055, GPU.pcbY + h / 2, z, { radius: 0.0005 });
    batch.box(m.cover, 0.007, h - 0.0006, w - 0.0006, EDGE - 0.0045, GPU.pcbY + h / 2, z, {
      radius: 0.0006,
    });
    batch.box(m.cover, 0.0035, 0.0022, 0.0028, EDGE - 0.0028, GPU.pcbY + h + 0.0009, z);
  }
  return EDGE - 0.008;
}

/** A small anti-sag post from the shroud to the card's front end. */
function support(batch: Batch, m: TowerMaterials): void {
  const height = GPU.bottomY - SHROUD_TOP;
  batch.cylinder(
    m.aluminium,
    0.0042,
    height - 0.004,
    'y',
    -0.025,
    SHROUD_TOP + height / 2 - 0.0005,
    0.07,
    {
      segments: 20,
    },
  );
  batch.cylinder(m.gunmetal, 0.009, 0.003, 'y', -0.025, SHROUD_TOP + 0.0015, 0.07, {
    segments: 24,
  });
  batch.cylinder(m.rubber, 0.006, 0.003, 'y', -0.025, GPU.bottomY - 0.0015, 0.07, { segments: 20 });
}

export interface GpuParts {
  /** x where the 8-pin plugs end, for the cables to leave from. */
  plugFace: number;
}

/** The graphics card, hanging from the top x16 slot with its fans facing down. */
export function buildGpu(batch: Batch, m: TowerMaterials, led: Led): GpuParts {
  fanSide(batch, m);
  coolerSide(batch, m, led);
  const plugFace = board(batch, m);
  support(batch, m);
  return { plugFace };
}
