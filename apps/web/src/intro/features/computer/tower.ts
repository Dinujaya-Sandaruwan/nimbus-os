import { Group, type Mesh, type MeshBasicMaterial, type PointLight } from 'three';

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
import { buildTrims, type Trim } from './towerTrims';
import { CaseLight, Led, RgbLight, RingLight, syncBefore } from './towerLeds';
import { createTowerMaterials } from './towerMaterials';
import { D, FRONT_FAN, RADIATOR, ROOF_FAN, SHEET } from './towerSpec';

function buildFans(): Fan[] {
  const fans: Fan[] = [];
  // Three intakes behind the front mesh.
  for (let i = 0; i < 3; i++) {
    const fan = createFan();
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
  /** Light washing across the board from the front pillar. */
  caseLight: PointLight;
  /** The build's colour thrown from beside the graphics card. */
  glow: PointLight;
  /** The light `glow` drives, in the scene: dark until the machine boots. */
  glowLight: PointLight;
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
    ...trims.map((trim) => trim.mesh),
    ...fans.map((fan) => fan.group),
    ...meshes,
  );

  const ring = new RingLight(front.ring, 1);
  const caseLight = new CaseLight(2.8, 0.5);
  // Down the front pillar behind the glass, clear of the metal fittings, so it
  // washes across the board from the front instead of flaring on a nickel ring.
  caseLight.light.position.set(-0.088, 0.33, 0.15);
  group.add(caseLight.light);
  // The build's colour, between the shroud and the card by the glass: it lights the
  // GPU's underside and the shroud, shows in the glass and spills a little
  // onto the desk beside the tower.
  const glow = new RgbLight(2.6, 0.9);
  glow.light.position.set(-0.08, 0.182, -0.04);
  group.add(glow.light);
  // The case's paint wraps everything, so it is drawn whenever any of the lights are.
  const body = meshes.find((mesh) => mesh.material === m.paint);
  if (body) syncBefore(body, [...ram, pump, gpu, ring, caseLight, glow]);

  return {
    group,
    fans,
    button: front.button,
    buttonRing: ring.source,
    hotspot: front.hotspot,
    ram: ram.map((led) => led.source),
    pump: pump.source,
    gpu: gpu.source,
    front: strips,
    trims,
    caseLight: caseLight.source,
    glow: glow.source,
    glowLight: glow.light,
    glass: m.glass,
  };
}
