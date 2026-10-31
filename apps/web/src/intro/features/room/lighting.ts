import { DirectionalLight, Group, HemisphereLight, Vector3 } from 'three';

import { ROOM } from '@/intro/shared/layout';
import { allOf, type Daylight, hemisphereBlend, lightBlend } from '@/intro/shared/render/daylight';
import type { Quality } from '@/intro/shared/render/quality';

/**
 * Which way the sun and moon shine: in through the window, down and a
 * little towards the back wall, so the bright patch lands on the rug in view.
 */
const SKY_DIRECTION = new Vector3(1, -0.75, -0.45).normalize();
const ROOM_CENTRE = new Vector3((ROOM.minX + ROOM.maxX) / 2, 1, (ROOM.backZ + ROOM.frontZ) / 2);

/**
 * Light from outside: the moon at night, the sun by day. It sits outside
 * the left wall and only reaches in through the window, since the walls and
 * ceiling cast shadows; that cut-out is the window-shaped patch on the floor.
 * A hemisphere stands in for light bounced around the room.
 */
export function buildLighting(quality: Quality): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'lighting';

  const sky = new DirectionalLight('#8ea3e0', 1);
  sky.position.copy(ROOM_CENTRE).addScaledVector(SKY_DIRECTION, -9);
  sky.target.position.copy(ROOM_CENTRE);
  sky.castShadow = quality.shadows;
  sky.shadow.mapSize.set(quality.keyShadowSize, quality.keyShadowSize);
  Object.assign(sky.shadow.camera, {
    left: -4.2,
    right: 4.2,
    top: 4.2,
    bottom: -4.2,
    near: 3,
    far: 16,
  });
  sky.shadow.bias = -0.0003;
  sky.shadow.normalBias = 0.03;
  sky.shadow.radius = 4;
  group.add(sky, sky.target);

  const bounce = new HemisphereLight('#3a4568', '#1a1512', 1);
  group.add(bounce);

  return {
    group,
    daylight: allOf(
      lightBlend(sky, { color: '#9fb2e8', intensity: 0.7 }, { color: '#fff0d8', intensity: 9 }),
      hemisphereBlend(
        bounce,
        { sky: '#3a4568', ground: '#1a1512', intensity: 0.95 },
        { sky: '#dfe3ea', ground: '#a08c74', intensity: 2.6 },
      ),
    ),
  };
}
