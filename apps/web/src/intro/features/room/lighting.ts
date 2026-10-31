import { DirectionalLight, Group, HemisphereLight } from 'three';

import { CORKBOARD, ROOM, TOWER } from '@/intro/shared/layout';
import type { Quality } from '@/intro/shared/render/quality';

/**
 * Night light for the room: a cool, low key light as if from a street lamp
 * outside the window, and faint bounce.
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
  return group;
}
