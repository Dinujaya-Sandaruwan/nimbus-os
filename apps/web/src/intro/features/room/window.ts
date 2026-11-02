import { Group, MeshStandardMaterial, RectAreaLight } from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import { allOf, type Daylight, lightBlend } from '@/intro/shared/render/daylight';
import { box, place } from '@/intro/shared/render/meshes';
import type { Quality } from '@/intro/shared/render/quality';

import { buildCurtains } from './curtains';
import { buildSnakePlant } from './plants';
import { buildRadiator } from './radiator';
import { buildWindowFrame } from './windowFrame';
import { buildWindowView } from './windowView';

/** Wall face of the window; x grows into the room. */
const WALL = ROOM.minX;

/** Window opening in the left wall's own 2D space (u = -z, v = y), for the shell's hole. */
export function windowHole() {
  return {
    u0: -(WINDOW.z + WINDOW.width / 2),
    u1: -(WINDOW.z - WINDOW.width / 2),
    v0: WINDOW.y - WINDOW.height / 2,
    v1: WINDOW.y + WINDOW.height / 2,
  };
}

/** The depth of the wall around the opening, and the sill inside. */
function buildReveal(): Group {
  const group = new Group();
  const plaster = new MeshStandardMaterial({ color: '#c8c2b6', roughness: 0.95 });
  const { z, y, width, height, depth } = WINDOW;
  const x = WALL - depth / 2;
  group.add(place(box(depth, 0.02, width, plaster), x, y + height / 2 + 0.01, z));
  group.add(place(box(depth, 0.02, width, plaster), x, y - height / 2 - 0.01, z));
  group.add(place(box(depth, height, 0.02, plaster), x, y, z - width / 2 - 0.01));
  group.add(place(box(depth, height, 0.02, plaster), x, y, z + width / 2 + 0.01));

  // Painted MDF, a step below the frame's white and satin rather than glossy,
  // so the daylight pouring over it doesn't burn out to a flat white bar.
  const sill = new MeshStandardMaterial({ color: '#c9c4ba', roughness: 0.68 });
  group.add(
    place(
      box(depth * 0.55 + 0.08, 0.03, width + 0.14, sill, { radius: 0.005 }),
      WALL - (depth * 0.55) / 2 + 0.04,
      y - height / 2 - 0.015,
      z,
    ),
  );
  return group;
}

/** A snake plant in a terracotta pot on the sill. */
function buildSillPlant(): Group {
  const sillY = WINDOW.y - WINDOW.height / 2;
  return place(buildSnakePlant(), WALL + 0.02, sillY, WINDOW.z + WINDOW.width / 2 - 0.2);
}

/**
 * Window in the left wall looking out on the city. The glass lets soft sky
 * light into the room: faint and cool at night, bright by day. The sun and
 * moon themselves are in the room lighting. `animate` sets how far the
 * curtains have swayed and the clouds drifted, in seconds.
 */
export function buildWindow(quality: Quality): {
  group: Group;
  daylight: Daylight;
  animate: (seconds: number) => void;
} {
  const group = new Group();
  group.name = 'window';
  const view = buildWindowView();
  const frame = buildWindowFrame(quality);
  const curtains = buildCurtains();
  group.add(
    view.group,
    buildReveal(),
    frame.group,
    curtains.group,
    buildRadiator(WALL, WINDOW.z, WINDOW.width * 0.8),
    buildSillPlant(),
  );

  // Sky light through the glass. An area light only lights what is in front
  // of it and casts no shadows, so it hangs upright in the mouth of the
  // reveal, just proud of the handles: hung outside, it lit the side of every
  // bead, sash and lever that faced the glass, and seen at an angle those thin
  // lit faces broke into white dashes; tilted down, its plane swung behind
  // the lower sashes and burned them white.
  const light = new RectAreaLight('#8ea3e0', 5, WINDOW.width - 0.2, WINDOW.height - 0.3);
  light.position.set(WALL - 0.025, WINDOW.y + 0.06, WINDOW.z);
  light.lookAt(WALL + 1, WINDOW.y + 0.06, WINDOW.z);
  group.add(light);
  return {
    group,
    animate: (seconds) => {
      curtains.sway(seconds);
      view.drift(seconds);
    },
    daylight: allOf(
      view.daylight,
      frame.daylight,
      curtains.daylight,
      lightBlend(
        light,
        { color: '#8ea3e0', intensity: 5 },
        { color: '#f1efe9', intensity: 15 },
        { color: '#c8b8dc', intensity: 9 },
      ),
    ),
  };
}
