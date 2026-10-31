import { Group, MeshStandardMaterial, Path, PlaneGeometry, Shape, ShapeGeometry } from 'three';

import { DOOR, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import { plasterMaps, woodMaps } from './textures';
import { windowHole } from './window';

/**
 * Walls, floor and ceiling. The back wall is a shape rather than a plane so
 * its UVs are in metres and the plaster keeps the same scale everywhere.
 */
export function buildShell(): Group {
  const group = new Group();
  group.name = 'shell';
  const width = ROOM.maxX - ROOM.minX;
  const depth = ROOM.frontZ - ROOM.backZ;

  // Warm off-white walls, with the wall behind the desk painted a muted blue.
  const plaster = new MeshStandardMaterial({
    ...plasterMaps(
      [0.5, 0.5],
      [
        [196, 190, 179],
        [209, 203, 192],
      ],
    ),
    roughness: 1,
  });
  const accent = new MeshStandardMaterial({
    ...plasterMaps(
      [0.5, 0.5],
      [
        [72, 84, 106],
        [80, 93, 116],
      ],
    ),
    roughness: 1,
  });
  // Walls cast too: they are what keeps the sun and moon out except through the window.
  const wall = { castShadow: true };

  const outline = new Shape()
    .moveTo(ROOM.minX, 0)
    .lineTo(ROOM.maxX, 0)
    .lineTo(ROOM.maxX, ROOM.ceilingY)
    .lineTo(ROOM.minX, ROOM.ceilingY)
    .closePath();
  const backWall = makeMesh(new ShapeGeometry(outline), accent, wall);
  backWall.position.z = ROOM.backZ;
  group.add(backWall);

  // The left wall has the window cut out of it. In its own space u runs along -z.
  const hole = windowHole();
  const leftOutline = new Shape()
    .moveTo(-ROOM.frontZ, 0)
    .lineTo(-ROOM.backZ, 0)
    .lineTo(-ROOM.backZ, ROOM.ceilingY)
    .lineTo(-ROOM.frontZ, ROOM.ceilingY)
    .closePath();
  leftOutline.holes.push(
    new Path()
      .moveTo(hole.u0, hole.v0)
      .lineTo(hole.u0, hole.v1)
      .lineTo(hole.u1, hole.v1)
      .lineTo(hole.u1, hole.v0)
      .closePath(),
  );
  const left = makeMesh(new ShapeGeometry(leftOutline), plaster, wall);
  left.rotation.y = Math.PI / 2;
  left.position.x = ROOM.minX;
  group.add(left);
  const right = makeMesh(metricPlane(depth, ROOM.ceilingY), plaster, wall);
  right.rotation.y = -Math.PI / 2;
  right.position.set(ROOM.maxX, ROOM.ceilingY / 2, (ROOM.backZ + ROOM.frontZ) / 2);
  group.add(right);
  const front = makeMesh(metricPlane(width, ROOM.ceilingY), plaster, wall);
  front.rotation.y = Math.PI;
  front.position.set((ROOM.minX + ROOM.maxX) / 2, ROOM.ceilingY / 2, ROOM.frontZ);
  group.add(front);

  const ceiling = makeMesh(
    new PlaneGeometry(width, depth),
    new MeshStandardMaterial({ color: '#e6e3dc', roughness: 0.95 }),
    wall,
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set((ROOM.minX + ROOM.maxX) / 2, ROOM.ceilingY, (ROOM.backZ + ROOM.frontZ) / 2);
  group.add(ceiling);

  const floorMaps = woodMaps(
    { planks: 6, dark: [34, 22, 15], light: [92, 63, 42], seed: 21, seams: true },
    [width / 1.1, depth / 1.1],
  );
  const floor = makeMesh(
    new PlaneGeometry(width, depth),
    new MeshStandardMaterial({ ...floorMaps, roughness: 1, envMapIntensity: 0.8 }),
    { castShadow: false },
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((ROOM.minX + ROOM.maxX) / 2, 0, (ROOM.backZ + ROOM.frontZ) / 2);
  group.add(floor);

  // Stepped plaster cornice where the walls meet the ceiling.
  const cornice = new MeshStandardMaterial({ color: '#e4e0d8', roughness: 0.8 });
  const centreX = (ROOM.minX + ROOM.maxX) / 2;
  const centreZ = (ROOM.backZ + ROOM.frontZ) / 2;
  for (const [size, drop] of [
    [0.07, 0.035],
    [0.035, 0.085],
  ] as const) {
    const y = ROOM.ceilingY - drop / 2;
    const inset = size / 2;
    group.add(
      place(box(width, drop, size, cornice), centreX, y, ROOM.backZ + inset),
      place(box(width, drop, size, cornice), centreX, y, ROOM.frontZ - inset),
      place(box(size, drop, depth, cornice), ROOM.minX + inset, y, centreZ),
      place(box(size, drop, depth, cornice), ROOM.maxX - inset, y, centreZ),
    );
  }

  // Skirting boards.
  const skirting = new MeshStandardMaterial({ color: '#e2ded6', roughness: 0.5 });
  group.add(
    place(
      box(width, 0.08, 0.015, skirting),
      (ROOM.minX + ROOM.maxX) / 2,
      0.04,
      ROOM.backZ + 0.0075,
    ),
  );
  group.add(
    place(
      box(0.015, 0.08, depth, skirting),
      ROOM.minX + 0.0075,
      0.04,
      (ROOM.backZ + ROOM.frontZ) / 2,
    ),
  );
  group.add(
    place(
      box(0.015, 0.08, depth, skirting),
      ROOM.maxX - 0.0075,
      0.04,
      (ROOM.backZ + ROOM.frontZ) / 2,
    ),
  );

  // Front wall, broken by the door.
  const doorLeft = DOOR.x - DOOR.width / 2 - 0.07;
  const doorRight = DOOR.x + DOOR.width / 2 + 0.07;
  for (const [from, to] of [
    [ROOM.minX, doorLeft],
    [doorRight, ROOM.maxX],
  ] as const) {
    group.add(
      place(box(to - from, 0.08, 0.015, skirting), (from + to) / 2, 0.04, ROOM.frontZ - 0.0075),
    );
  }

  // Wall socket under the desk with a plug in it.
  const socketPlate = new MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.4 });
  group.add(
    place(box(0.085, 0.085, 0.01, socketPlate, { radius: 0.006 }), 1.72, 0.32, ROOM.backZ + 0.005),
  );
  group.add(
    place(
      box(0.04, 0.05, 0.035, new MeshStandardMaterial({ color: '#111216', roughness: 0.5 }), {
        radius: 0.006,
      }),
      1.72,
      0.32,
      ROOM.backZ + 0.025,
    ),
  );

  return group;
}

/**
 * A plane whose UVs are in metres, like the shape-built walls, so a shared
 * texture keeps the same scale on every wall rather than stretching to fit.
 */
function metricPlane(width: number, height: number): PlaneGeometry {
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  if (uv) {
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height);
  }
  return geometry;
}
