import { Group } from 'three';

import { DESK, MONITOR, ROOM, TOWER } from '@/intro/shared/layout';

import { MAT } from './peripheralsMat';
import { softGlow } from './softGlow';

/** Clear of the surface a pool lies on, so it doesn't fight with it. */
const POOL_LIFT = 0.0012;

/**
 * The light the PC throws on what's round it: a pool on the wall behind the
 * monitor, another behind the tower, and the lit panel's on the desk under it.
 * The desk itself has no lights of its own. The pools are drawn, not lit: a real
 * light coming on changes the shader every material in the room is drawn with,
 * and on a first visit the GPU takes seconds to build those shaders.
 */
export function buildDeskLights() {
  const group = new Group();
  group.name = 'desk lights';
  const bias = softGlow(0.95, 0.62);
  bias.mesh.position.set(MONITOR.x, MONITOR.y + 0.03, ROOM.backZ + POOL_LIFT);
  const wash = softGlow(0.72, 0.68);
  wash.mesh.position.set(TOWER.x, DESK.topY + TOWER.height * 0.75, ROOM.backZ + POOL_LIFT);
  const spill = softGlow(0.62, 0.36);
  spill.mesh.rotation.x = -Math.PI / 2;
  spill.mesh.position.set(MONITOR.x, DESK.topY + MAT.thickness + POOL_LIFT, MONITOR.z + 0.32);
  group.add(bias.mesh, wash.mesh, spill.mesh);
  return {
    group,
    bias: bias.material,
    wash: wash.material,
    spill: spill.material,
  };
}

export type DeskLights = ReturnType<typeof buildDeskLights>;
