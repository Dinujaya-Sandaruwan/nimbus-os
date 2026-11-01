import { CylinderGeometry, Group, Vector3 } from 'three';

import { ROOM, SCONCE } from '@/intro/shared/layout';
import { type Daylight, nightLamp } from '@/intro/shared/render/daylight';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';

import { drumShade } from './lampShade';

const SHADE_HEIGHT = 0.14;

/**
 * Brass swing-arm sconce beside the shelf. Its linen drum shade glows warm
 * and lights the PC below it and the shelf above it.
 */
export function buildSconce(): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'sconce';
  const brass = metal('#b08a4a', 0.32);

  const plate = new Vector3(SCONCE.wallX, SCONCE.y + 0.1, ROOM.backZ);
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.045, 0.045, 0.018, 32), brass),
      plate.x,
      plate.y,
      plate.z + 0.009,
      [Math.PI / 2, 0, 0],
    ),
  );
  const top = new Vector3(SCONCE.x, SCONCE.y + SHADE_HEIGHT / 2 + 0.05, SCONCE.z);
  const knuckle = new Vector3(plate.x - 0.03, plate.y, plate.z + 0.06);
  group.add(rod(plate.clone().setZ(plate.z + 0.018), knuckle, 0.007, brass));
  group.add(rod(knuckle, new Vector3(top.x, plate.y, top.z), 0.006, brass));
  group.add(rod(new Vector3(top.x, plate.y, top.z), top, 0.006, brass));
  group.add(
    place(box(0.022, 0.022, 0.022, brass, { radius: 0.006 }), knuckle.x, knuckle.y, knuckle.z),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.014, 0.014, 0.035, 16), brass),
      top.x,
      top.y - 0.02,
      top.z,
    ),
  );

  const shade = drumShade({
    top: 0.07,
    bottom: 0.09,
    height: SHADE_HEIGHT,
    color: '#ffca94',
    up: 2.4,
    down: 3.4,
    reach: 2.6,
    fill: 0.6,
    // Close to the wall a firm cone looks cut out; blur it, and let the
    // cloth show the bulb behind it.
    penumbra: 0.7,
    litCloth: true,
    // Out in the room, clear of the walls either side of the corner.
    bounceAt: [-0.6, 0.5, 0.6],
  });
  shade.group.position.set(SCONCE.x, SCONCE.y, SCONCE.z);
  group.add(shade.group);
  for (const [y, r] of [
    [SCONCE.y + SHADE_HEIGHT / 2, 0.07],
    [SCONCE.y - SHADE_HEIGHT / 2, 0.09],
  ] as const) {
    const trim = makeMesh(new CylinderGeometry(r + 0.001, r + 0.001, 0.006, 40, 1, true), brass, {
      castShadow: false,
    });
    group.add(place(trim, SCONCE.x, y, SCONCE.z));
  }

  return { group, daylight: nightLamp(shade.lights, shade.glows) };
}
