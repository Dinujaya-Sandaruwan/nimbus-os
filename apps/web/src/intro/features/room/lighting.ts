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

  const sky = new DirectionalLight('#9fb2e8', 1.4);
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

  const bounce = new HemisphereLight('#4d5880', '#38342f', 2.2);
  group.add(bounce);

  return {
    group,
    daylight: allOf(
      // Evening: a low orange sun through the window, under a lilac dusk sky.
      lightBlend(
        sky,
        { color: '#9fb2e8', intensity: 1.4 },
        { color: '#fff0d8', intensity: 9 },
        { color: '#ff9a52', intensity: 5.5 },
      ),
      hemisphereBlend(
        bounce,
        { sky: '#4d5880', ground: '#38342f', intensity: 2.2 },
        { sky: '#dfe3ea', ground: '#c2b8a8', intensity: 2.6 },
        { sky: '#a6a2c6', ground: '#6a5a4e', intensity: 3.2 },
      ),
    ),
  };
}
