import { DirectionalLight, Group, HemisphereLight, Vector3 } from 'three';

import { ROOM } from '@/intro/shared/layout';
import {
  allOf,
  type Daylight,
  hemisphereBlend,
  lerp3,
  lightBlend,
} from '@/intro/shared/render/daylight';
import type { Quality } from '@/intro/shared/render/quality';

/**
 * Which way the light from outside shines in through the window, per time
 * of day. The moon comes in high and towards the back wall. The midday sun
 * is steeper, so its window-shaped patch lands half on the rug and half on
 * the boards. The evening sun is low and nearly level, so it rakes right
 * across the room and paints a long golden patch on the far wall.
 */
const MOON = new Vector3(1, -0.75, -0.45).normalize();
const NOON = new Vector3(1, -0.82, -0.3).normalize();
const DUSK = new Vector3(1, -0.13, -0.3).normalize();
const ROOM_CENTRE = new Vector3((ROOM.minX + ROOM.maxX) / 2, 1, (ROOM.backZ + ROOM.frontZ) / 2);
/** How far out the sun's shadow camera stands. */
const SUN_DISTANCE = 9;

/**
 * Light from outside: the moon at night, the sun by day. It sits outside
 * the left wall and only reaches in through the window, since the walls and
 * ceiling cast shadows; that cut-out is the window-shaped patch it throws.
 * A hemisphere stands in for light bounced around the room. By day it is
 * kept low: the window's own area light does the filling, so the room
 * falls off away from the window and the window wall stays in shade, as in
 * any photo of a room lit from one side.
 */
export function buildLighting(quality: Quality): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'lighting';

  const sky = new DirectionalLight('#9fb2e8', 1.4);
  sky.position.copy(ROOM_CENTRE).addScaledVector(MOON, -SUN_DISTANCE);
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
  // It swings round with the time of day, so it must keep updating its matrix.
  sky.userData.dynamic = true;
  group.add(sky, sky.target);

  const bounce = new HemisphereLight('#4d5880', '#38342f', 2.2);
  group.add(bounce);

  const direction = new Vector3();
  const aim: Daylight = (t) => {
    if (t <= 0.5) direction.lerpVectors(MOON, DUSK, t / 0.5);
    else direction.lerpVectors(DUSK, NOON, (t - 0.5) / 0.5);
    sky.position.copy(ROOM_CENTRE).addScaledVector(direction.normalize(), -SUN_DISTANCE);
    // Moonlight through cloud is soft-edged; direct sun draws a crisp patch.
    sky.shadow.radius = lerp3(t, 4, 2, 1.5);
  };

  return {
    group,
    daylight: allOf(
      aim,
      // Evening: a low orange sun under a lilac dusk sky.
      lightBlend(
        sky,
        { color: '#9fb2e8', intensity: 1.4 },
        { color: '#fff1dc', intensity: 20 },
        { color: '#ff9e55', intensity: 16 },
      ),
      hemisphereBlend(
        bounce,
        { sky: '#4d5880', ground: '#38342f', intensity: 2.2 },
        { sky: '#dfe3ea', ground: '#c9bba6', intensity: 1.05 },
        { sky: '#a9a0c2', ground: '#7a604c', intensity: 1.9 },
      ),
    ),
  };
}
