import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  PointLight,
  SpotLight,
  Vector3,
} from 'three';

import { DESK, ROOM, SCONCE, TOWER } from '@/intro/shared/layout';
import { type Daylight, nightLamp } from '@/intro/shared/render/daylight';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';

const SHADE_HEIGHT = 0.14;

/**
 * Brass swing-arm sconce beside the shelf. Its linen drum shade glows warm
 * and throws a pool of light onto the top of the PC so the case reads while
 * it is off; the bulb itself stays hidden inside the shade.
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
  const knuckle = new Vector3(plate.x - 0.03, plate.y, plate.z + 0.1);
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

  // Linen lets a little warm light through; well under the bloom threshold.
  const linen = new MeshStandardMaterial({
    color: '#e9dcc4',
    emissive: '#ffb066',
    emissiveIntensity: 0.55,
    roughness: 0.9,
    side: DoubleSide,
  });
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.07, 0.09, SHADE_HEIGHT, 40, 1, true), linen, {
        castShadow: false,
      }),
      SCONCE.x,
      SCONCE.y,
      SCONCE.z,
    ),
  );
  for (const [y, r] of [
    [SCONCE.y + SHADE_HEIGHT / 2, 0.07],
    [SCONCE.y - SHADE_HEIGHT / 2, 0.09],
  ] as const) {
    const trim = makeMesh(new CylinderGeometry(r + 0.001, r + 0.001, 0.006, 40, 1, true), brass, {
      castShadow: false,
    });
    group.add(place(trim, SCONCE.x, y, SCONCE.z));
  }

  const down = new SpotLight('#ffbf80', 5, 2.4, 0.75, 0.6, 2);
  down.position.set(SCONCE.x, SCONCE.y - 0.03, SCONCE.z);
  down.target.position.set(TOWER.x + 0.05, DESK.topY, TOWER.z);
  group.add(down, down.target);
  // Soft spill on the wall and the shelf around the shade.
  const spill = new PointLight('#ffb36b', 0.35, 1.4, 2);
  spill.position.set(SCONCE.x, SCONCE.y + 0.02, SCONCE.z - 0.05);
  group.add(spill);
  return { group, daylight: nightLamp([down, spill], [linen]) };
}
