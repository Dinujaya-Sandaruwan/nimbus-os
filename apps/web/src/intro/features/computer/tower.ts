import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type PointLight } from 'three';

import { Batch } from './batch';
import { createFan, type Fan, FAN_SIZE } from './fan';
import { FrontStrips } from './frontStrips';
import { buildBoard } from './towerBoard';
import { buildCables } from './towerCables';
import { buildCase } from './towerCase';
import { buildCooler } from './towerCooler';
import { buildGpu } from './towerGpu';
import { type TemperedGlass } from './towerGlass';
import { buildFrontIo } from './towerIo';
import { softGlow } from './softGlow';
import { buildTrims, type Trim } from './towerTrims';
import { CaseLight, Led, RingLight, syncBefore } from './towerLeds';
import { createTowerMaterials } from './towerMaterials';
import {
  BOARD_GLOW,
  BOARD_X,
  D,
  FRONT_FAN,
  H,
  RADIATOR,
  ROOF_FAN,
  SHEET,
  SHROUD_TOP,
  W,
} from './towerSpec';

function buildFans(): Fan[] {
  const fans: Fan[] = [];
  // Three intakes behind the front mesh.
  for (let i = 0; i < 3; i++) {
    // Their glow lies on the mesh's face: seen through the mesh it would break into dots.
    const fan = createFan(D / 2 + 0.0016 - FRONT_FAN.z);
    fan.group.position.set(FRONT_FAN.x, FRONT_FAN.firstY + i * (FAN_SIZE + 0.005), FRONT_FAN.z);
    fans.push(fan);
  }
  // Two under the radiator, pulling air up through it.
  for (const z of ROOF_FAN.z) {
    const fan = createFan();
    fan.group.rotation.x = Math.PI / 2;
    fan.group.position.set(RADIATOR.x, ROOF_FAN.y, z);
    fans.push(fan);
  }
  // One exhaust at the back.
  const rear = createFan();
  rear.group.position.set(RADIATOR.x, 0.36, -D / 2 + SHEET + 0.0135);
  fans.push(rear);
  return fans;
}

export interface Tower {
  group: Group;
  fans: Fan[];
  button: Mesh;
  buttonRing: MeshBasicMaterial;
  hotspot: Mesh;
  /** The whole case as a target, never drawn: people click the PC, not just its button. */
  clickArea: Mesh;
  /**
   * RGB colours set each frame; the PC shows a diffused version of them.
   * One per RAM stick, bottom slot first, so they can light in turn.
   */
  ram: MeshBasicMaterial[];
  /** The ring on the CPU cooler's pump. */
  pump: MeshBasicMaterial;
  /** The light strip along the graphics card. */
  gpu: MeshBasicMaterial;
  /** The light strips down the front of the case. */
  front: FrontStrips;
  /** The other strips on and in the case, each lit in the colour for its height. */
  trims: Trim[];
  /** Light behind the parts inside the case, so the build shows against it. */
  interior: { board: MeshBasicMaterial; shroud: MeshBasicMaterial };
  /** Light washing across the board from the front pillar. */
  caseLight: PointLight;
  /** The tempered glass side, whose reflections change with the time of day. */
  glass: TemperedGlass;
}

/** Mid-tower with a glass side and a mesh front, origin at the centre of its footprint. */
export function buildTower(): Tower {
  const group = new Group();
  group.name = 'tower';
  const fans = buildFans();
  const m = createTowerMaterials();
  const batch = new Batch();

  // Smoked RAM diffusers, one per stick so they can light in turn: a soft
  // coloured line, a little dimmer than the pump and GPU.
  const ram = Array.from({ length: 4 }, () => new Led(0.4, '#62646a'));
  const pump = new Led(0.5);
  const gpu = new Led(0.5);
  const shell = buildCase(batch, m);
  const front = buildFrontIo(batch, m);
  const board = buildBoard(batch, m, ram);
  buildCooler(batch, m, pump);
  const card = buildGpu(batch, m, gpu);
  buildCables(batch, m, { ...board, plugFace: card.plugFace });

  const strips = new FrontStrips();
  const meshes = batch.build();
  const trims = buildTrims();
  group.add(
    shell.group,
    front.group,
    strips.mesh,
    strips.glow.mesh,
    ...trims.map((trim) => trim.mesh),
    ...fans.map((fan) => fan.group),
    ...meshes,
  );

  // Behind the parts, which stand out dark against it, and along the shroud they rise from.
  const boardGlow = softGlow(BOARD_GLOW.radiusZ, BOARD_GLOW.radiusY);
  boardGlow.mesh.rotation.y = -Math.PI / 2;
  boardGlow.mesh.position.set(BOARD_X - 0.0015, BOARD_GLOW.y, BOARD_GLOW.z);
  const shroudGlow = softGlow(W * 0.5, D * 0.42);
  shroudGlow.mesh.rotation.x = -Math.PI / 2;
  shroudGlow.mesh.position.set(0, SHROUD_TOP + 0.0015, -0.05);
  group.add(boardGlow.mesh, shroudGlow.mesh);

  const clickArea = new Mesh(new BoxGeometry(W, H, D), new MeshBasicMaterial());
  clickArea.position.y = H / 2;
  clickArea.visible = false;
  group.add(clickArea);

  const ring = new RingLight(front.ring, 1);
  const caseLight = new CaseLight(7, 0.5);
  // Down the front pillar behind the glass, clear of the metal fittings, so it
  // washes across the board from the front instead of flaring on a nickel ring.
  caseLight.light.position.set(-0.088, 0.33, 0.15);
  group.add(caseLight.light);
  // The case's paint wraps everything, so it is drawn whenever any of the lights are.
  const body = meshes.find((mesh) => mesh.material === m.paint);
  if (body) syncBefore(body, [...ram, pump, gpu, ring, caseLight]);

  return {
    group,
    fans,
    button: front.button,
    buttonRing: ring.source,
    hotspot: front.hotspot,
    clickArea,
    ram: ram.map((led) => led.source),
    pump: pump.source,
    gpu: gpu.source,
    front: strips,
    trims,
    interior: { board: boardGlow.material, shroud: shroudGlow.material },
    caseLight: caseLight.source,
    glass: m.glass,
  };
}
