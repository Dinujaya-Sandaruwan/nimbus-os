import { CylinderGeometry, Group, MeshStandardMaterial } from 'three';

import { DOOR, DOOR_CASING as CASING, LIGHT_SWITCH, ROOM } from '@/intro/shared/layout';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

/**
 * Panelled door in the front wall with its casing, a lever handle and the
 * light switch beside it. Everything faces into the room (-z).
 */
export function buildDoor(): Group {
  const group = new Group();
  group.name = 'door';
  const { x, width, height } = DOOR;
  const wall = ROOM.frontZ;
  const paint = new MeshStandardMaterial({ color: '#cbc5b8', roughness: 0.5 });
  const inset = new MeshStandardMaterial({ color: '#bdb7aa', roughness: 0.55 });

  group.add(place(box(width, height, 0.04, paint, { radius: 0.004 }), x, height / 2, wall - 0.005));
  // Two raised panels, tall below and short above.
  const panelWidth = width - 0.2;
  for (const [y, h] of [
    [0.55, 0.78],
    [1.47, 0.86],
  ] as const) {
    group.add(place(box(panelWidth, h, 0.012, inset, { radius: 0.006 }), x, y, wall - 0.028));
  }

  // Casing round the opening.
  for (const side of [-1, 1]) {
    group.add(
      place(
        box(CASING, height + CASING, 0.02, paint, { radius: 0.004 }),
        x + side * (width / 2 + CASING / 2),
        (height + CASING) / 2,
        wall - 0.01,
      ),
    );
  }
  group.add(
    place(
      box(width + 2 * CASING, CASING, 0.02, paint, { radius: 0.004 }),
      x,
      height + CASING / 2,
      wall - 0.01,
    ),
  );

  // Lever handle on the right as you face the door from the room (-x side of the slab).
  const steel = metal('#b9b6ae', 0.28);
  const handleX = x - width / 2 + 0.08;
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.028, 0.028, 0.012, 24), steel),
      handleX,
      1.02,
      wall - 0.03,
      [Math.PI / 2, 0, 0],
    ),
  );
  group.add(
    place(box(0.13, 0.018, 0.018, steel, { radius: 0.008 }), handleX + 0.055, 1.02, wall - 0.06),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.008, 0.008, 0.04, 10), steel),
      handleX,
      1.02,
      wall - 0.045,
      [Math.PI / 2, 0, 0],
    ),
  );

  // Light switch on the wall by the latch, where a hand reaches for it on the way in.
  const plate = new MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.4 });
  const { x: switchX, y: switchY } = LIGHT_SWITCH;
  group.add(
    place(box(0.085, 0.085, 0.01, plate, { radius: 0.006 }), switchX, switchY, wall - 0.005),
  );
  group.add(
    place(
      box(0.03, 0.045, 0.012, plate, { radius: 0.004 }),
      switchX,
      switchY,
      wall - 0.012,
      [-0.12, 0, 0],
    ),
  );
  return group;
}
