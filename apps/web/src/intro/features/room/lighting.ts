import { DirectionalLight, Group, HemisphereLight, RectAreaLight } from 'three';

import { CORKBOARD, ROOM, SHELF, TOWER } from '@/intro/shared/layout';
import { glow } from '@/intro/shared/render/materials';
import { box, place } from '@/intro/shared/render/meshes';
import type { Quality } from '@/intro/shared/render/quality';

/** Length of the LED strip under the shelf. */
export const SHELF_LED_WIDTH = SHELF.maxX - SHELF.minX - 0.12;

/**
 * Night light for the room: a cool, low key light as if from a street lamp
 * outside an off-screen window, faint bounce, and an LED strip under the
 * shelf that pools light on top of the PC so the case reads while it is off.
 */
export function buildLighting(quality: Quality): Group {
  const group = new Group();
  group.name = 'lighting';

  const key = new DirectionalLight('#8ea3e0', 0.85);
  key.position.set(ROOM.minX + 0.6, 2.5, 1.8);
  key.target.position.set((CORKBOARD.x + TOWER.x) / 2, 0.9, ROOM.backZ);
  key.castShadow = quality.shadows;
  key.shadow.mapSize.set(quality.keyShadowSize, quality.keyShadowSize);
  Object.assign(key.shadow.camera, {
    left: -3,
    right: 3,
    top: 2.2,
    bottom: -2.2,
    near: 0.5,
    far: 9,
  });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  group.add(key, key.target);

  group.add(new HemisphereLight('#2c3656', '#100d0c', 0.6));

  const x = (SHELF.minX + SHELF.maxX) / 2;
  const z = ROOM.backZ + SHELF.depth - 0.05;
  const strip = new RectAreaLight('#cfdcff', 22, SHELF_LED_WIDTH, 0.03);
  strip.position.set(x, SHELF.y - 0.02, z);
  strip.lookAt(x, 0, z + 0.25);
  group.add(strip);
  group.add(
    place(
      box(SHELF_LED_WIDTH, 0.006, 0.012, glow('#e2eaff', 3), {
        castShadow: false,
        receiveShadow: false,
      }),
      x,
      SHELF.y - 0.016,
      z,
    ),
  );

  return group;
}
