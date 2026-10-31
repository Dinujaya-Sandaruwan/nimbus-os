import { Group, MeshStandardMaterial } from 'three';

import { ROOM, WARDROBE } from '@/intro/shared/layout';
import { metal } from '@/intro/shared/render/materials';
import { box, place } from '@/intro/shared/render/meshes';

import { fabric } from './fabric';
import { oak } from './textures';

const PLINTH = 0.08;

/** Two-door oak wardrobe in the corner, with storage boxes on top. */
export function buildWardrobe(): Group {
  const group = new Group();
  group.name = 'wardrobe';
  const { minX, maxX, depth, height } = WARDROBE;
  const width = maxX - minX;
  const cx = (minX + maxX) / 2;
  const back = ROOM.frontZ;
  const cz = back - depth / 2;
  const front = back - depth;

  group.add(
    place(
      box(
        width - 0.04,
        PLINTH,
        depth - 0.04,
        new MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.7 }),
      ),
      cx,
      PLINTH / 2,
      cz,
    ),
  );
  const body = height - PLINTH;
  group.add(
    place(
      box(width, body, depth - 0.02, oak(45), { radius: 0.008 }),
      cx,
      PLINTH + body / 2,
      cz + 0.01,
    ),
  );

  // Doors stand proud of the carcass with a hairline gap between them.
  const doorWidth = width / 2 - 0.012;
  const handles = metal('#18181b', 0.35);
  for (const side of [-1, 1]) {
    const doorX = cx + side * (width / 4);
    group.add(
      place(
        box(doorWidth, body - 0.03, 0.02, oak(46 + side), { radius: 0.004 }),
        doorX,
        PLINTH + body / 2,
        front,
      ),
    );
    group.add(
      place(
        box(0.014, 0.32, 0.014, handles, { radius: 0.006 }),
        cx + side * 0.05,
        1.12,
        front - 0.03,
      ),
    );
    for (const dy of [-0.13, 0.13]) {
      group.add(place(box(0.01, 0.01, 0.02, handles), cx + side * 0.05, 1.12 + dy, front - 0.017));
    }
  }

  // Storage boxes on top.
  const canvasBin = fabric({ color: [96, 102, 116], seed: 81, repeat: [1, 1], creases: 2 });
  const linen = fabric({ color: [196, 186, 166], seed: 82, repeat: [1, 1], creases: 2 });
  group.add(
    place(box(0.44, 0.26, 0.4, canvasBin, { radius: 0.02 }), cx - 0.24, height + 0.13, cz + 0.02),
  );
  group.add(
    place(
      box(0.36, 0.2, 0.34, linen, { radius: 0.02 }),
      cx + 0.2,
      height + 0.1,
      cz + 0.04,
      [0, 0.12, 0],
    ),
  );
  return group;
}
