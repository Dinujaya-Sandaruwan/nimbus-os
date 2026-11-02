import { Group } from 'three';

import { DESK, ROOM, TOWER } from '@/intro/shared/layout';

import { softGlow } from './softGlow';

/** Clear of the wall, so a pool doesn't fight with it. */
const POOL_LIFT = 0.0012;

/**
 * The light the PC throws on the wall behind the tower. The monitor has no bias
 * lighting and the desk no lights of their own. The pool is drawn, not lit: a real light coming on changes the shader every material in the room is
 * drawn with, and on a first visit the GPU takes seconds to build those shaders.
 */
export function buildDeskLights() {
  const group = new Group();
  group.name = 'desk lights';
  const wash = softGlow(0.72, 0.68);
  wash.mesh.position.set(TOWER.x, DESK.topY + TOWER.height * 0.75, ROOM.backZ + POOL_LIFT);
  group.add(wash.mesh);
  return {
    group,
    wash: wash.material,
  };
}

export type DeskLights = ReturnType<typeof buildDeskLights>;
