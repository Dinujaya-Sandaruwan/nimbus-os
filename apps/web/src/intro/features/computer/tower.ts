import {
  Color,
  CylinderGeometry,
  Group,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  TorusGeometry,
  Vector3,
} from 'three';

import { TOWER } from '@/intro/shared/layout';
import { plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';

import { Batch } from './batch';
import { createFan, type Fan, FAN_SIZE } from './fan';
import { buildCase } from './towerCase';
import { buildFrontIo } from './towerIo';
import { createTowerMaterials } from './towerMaterials';
import { gpuTexture, motherboardTexture } from './textures';
import { FRONT_FAN } from './towerSpec';

const W = TOWER.width;
const H = TOWER.height;
const D = TOWER.depth;
/** Motherboard tray, just inside the solid right-hand panel. */
const BOARD_X = W / 2 - 0.022;

const unlit = () => new MeshBasicMaterial({ color: new Color('#050507') });

function buildInternals(rgb: MeshBasicMaterial[]) {
  const group = new Group();

  // Motherboard, seen side-on through the glass.
  const board = makeMesh(
    new PlaneGeometry(0.244, 0.305),
    new MeshStandardMaterial({ map: motherboardTexture(), roughness: 0.6, metalness: 0.2 }),
    { castShadow: false },
  );
  board.rotation.y = -Math.PI / 2;
  board.position.set(BOARD_X - 0.002, 0.2925, -0.088);
  group.add(board);

  const heatsink = new MeshStandardMaterial({ color: '#2a2d34', roughness: 0.35, metalness: 0.85 });
  group.add(
    place(box(0.024, 0.03, 0.12, heatsink, { radius: 0.003 }), BOARD_X - 0.014, 0.428, -0.085),
  );
  group.add(
    place(box(0.024, 0.11, 0.028, heatsink, { radius: 0.003 }), BOARD_X - 0.014, 0.35, -0.16),
  );
  group.add(
    place(box(0.03, 0.13, 0.026, heatsink, { radius: 0.003 }), BOARD_X - 0.017, 0.36, -0.195),
  );

  // RAM: four sticks with light bars along their exposed edge.
  const spreader = new MeshStandardMaterial({ color: '#1e2026', roughness: 0.3, metalness: 0.8 });
  for (let i = 0; i < 4; i++) {
    const z = -0.03 + i * 0.009;
    group.add(place(box(0.032, 0.134, 0.006, spreader), BOARD_X - 0.017, 0.341, z));
    const light = unlit();
    rgb.push(light);
    group.add(
      place(box(0.004, 0.13, 0.0055, light, { castShadow: false }), BOARD_X - 0.035, 0.341, z),
    );
  }

  // AIO pump block with a lit ring and a mirror face.
  const pumpX = BOARD_X - 0.024;
  const pump = new Group();
  pump.add(
    makeMesh(
      new CylinderGeometry(0.032, 0.034, 0.045, 40).rotateZ(Math.PI / 2),
      plastic('#15161a', 0.35),
    ),
  );
  const pumpRing = unlit();
  rgb.push(pumpRing);
  const ring = makeMesh(new TorusGeometry(0.027, 0.0028, 8, 40).rotateY(Math.PI / 2), pumpRing, {
    castShadow: false,
  });
  ring.position.x = -0.023;
  const mirror = makeMesh(
    new CylinderGeometry(0.024, 0.024, 0.002, 40).rotateZ(Math.PI / 2),
    new MeshStandardMaterial({ color: '#050608', roughness: 0.05, metalness: 1 }),
    { castShadow: false },
  );
  mirror.position.x = -0.023;
  pump.add(ring, mirror);
  pump.position.set(pumpX, 0.357, -0.085);
  group.add(pump);

  // 240mm radiator in the roof, with two fans pulling air up through it.
  const radiator = new MeshStandardMaterial({ color: '#16171b', roughness: 0.6, metalness: 0.5 });
  group.add(place(box(0.122, 0.027, 0.275, radiator), -0.01, H - 0.02, -0.063));

  // Sleeved coolant hoses from the pump to the radiator end tanks.
  const hose = new MeshStandardMaterial({ color: '#0e0e11', roughness: 0.75 });
  for (const offset of [-0.012, 0.012]) {
    group.add(
      tube(
        [
          new Vector3(pumpX - 0.005, 0.385, -0.085 + offset),
          new Vector3(pumpX - 0.02, 0.43, -0.03 + offset),
          new Vector3(-0.01 + offset, 0.44, 0.04),
          new Vector3(-0.01 + offset, H - 0.035, 0.065),
        ],
        0.0055,
        hose,
        { segments: 24, radialSegments: 8, castShadow: false },
      ),
    );
  }

  // Graphics card hanging from the top slot, fans facing down.
  const shroud = new MeshStandardMaterial({ map: gpuTexture(), roughness: 0.4, metalness: 0.6 });
  const body = new MeshStandardMaterial({ color: '#2a2c31', roughness: 0.45, metalness: 0.5 });
  const gpu = box(0.14, 0.055, 0.31, [body, shroud, body, body, body, body]);
  gpu.position.set(0.025, 0.23, -0.06);
  group.add(gpu);
  const gpuBar = unlit();
  rgb.push(gpuBar);
  group.add(place(box(0.002, 0.005, 0.2, gpuBar, { castShadow: false }), -0.0465, 0.209, -0.02));

  // Sleeved cables.
  const sleeve = new MeshStandardMaterial({ color: '#0c0c0f', roughness: 0.8 });
  group.add(
    tube(
      [
        new Vector3(0.005, 0.258, 0.07),
        new Vector3(-0.02, 0.285, 0.105),
        new Vector3(-0.025, 0.2, 0.13),
        new Vector3(0, 0.125, 0.125),
      ],
      0.007,
      sleeve,
      { segments: 24, castShadow: false },
    ),
  );
  group.add(
    tube(
      [
        new Vector3(BOARD_X - 0.01, 0.34, 0.036),
        new Vector3(BOARD_X - 0.03, 0.26, 0.075),
        new Vector3(BOARD_X - 0.02, 0.125, 0.09),
      ],
      0.009,
      sleeve,
      { segments: 24, castShadow: false },
    ),
  );
  return group;
}

function buildFans(): Fan[] {
  const fans: Fan[] = [];
  // Three intakes behind the front glass.
  for (let i = 0; i < 3; i++) {
    const fan = createFan();
    fan.group.position.set(FRONT_FAN.x, FRONT_FAN.firstY + i * (FAN_SIZE + 0.005), FRONT_FAN.z);
    fans.push(fan);
  }
  // Two under the radiator, blowing up.
  for (const z of [-0.132, -0.005]) {
    const fan = createFan();
    fan.group.rotation.x = -Math.PI / 2;
    fan.group.position.set(-0.01, H - 0.046, z);
    fans.push(fan);
  }
  // One exhaust at the back.
  const rear = createFan();
  rear.group.position.set(-0.01, 0.345, -D / 2 + 0.018);
  fans.push(rear);
  return fans;
}

export interface Tower {
  group: Group;
  fans: Fan[];
  button: Mesh;
  buttonRing: MeshBasicMaterial;
  hotspot: Mesh;
  /** Unlit strips (RAM, pump, GPU) that light up with the RGB. */
  strips: MeshBasicMaterial[];
  lights: PointLight[];
}

/** Mid-tower with a glass side and front, origin at the centre of its footprint. */
export function buildTower(): Tower {
  const group = new Group();
  group.name = 'tower';
  const strips: MeshBasicMaterial[] = [];
  const fans = buildFans();
  const m = createTowerMaterials();
  const batch = new Batch();
  const shell = buildCase(batch, m);
  const front = buildFrontIo(batch, m);
  group.add(shell.group, front.group, buildInternals(strips), ...fans.map((fan) => fan.group));
  group.add(...batch.build());

  const upper = new PointLight('#6a5cff', 0, 1.4, 2);
  upper.position.set(-0.03, 0.33, 0.05);
  const lower = new PointLight('#ff4fd8', 0, 1.4, 2);
  lower.position.set(-0.03, 0.15, 0.17);
  const lights = [upper, lower];
  group.add(...lights);

  return {
    group,
    fans,
    button: front.button,
    buttonRing: front.ring,
    hotspot: front.hotspot,
    strips,
    lights,
  };
}
