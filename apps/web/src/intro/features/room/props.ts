import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM, SHELF } from '@/intro/shared/layout';
import { glow, plastic } from '@/intro/shared/render/materials';
import { box, contactShadow, makeMesh, place } from '@/intro/shared/render/meshes';

import { can, mug, phone } from './deskGear';
import { headphoneCable, headphoneStand } from './headphones';
import { buildDuck } from './duck';
import { notebook, pen } from './stationery';

import { cubeFaceTexture, printoutTexture } from './propTextures';
import { buildShelfBooks } from './shelfBooks';

function buildShelfProps(): Group {
  const group = new Group();
  const surface = SHELF.y + 0.0125;
  group.add(buildShelfBooks(surface));
  group.add(
    place(
      contactShadow({ width: 0.47, depth: 0.19, strength: 0.45 }),
      1.843,
      surface + 0.0006,
      -2.09,
    ),
  );

  // Succulent in a pot.
  const potX = 2.15;
  const potZ = ROOM.backZ + 0.1;
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.05, 0.038, 0.08, 24), plastic('#e9e4da', 0.45)),
      potX,
      surface + 0.04,
      potZ,
    ),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.046, 0.046, 0.005, 24), plastic('#2a1d14', 1)),
      potX,
      surface + 0.075,
      potZ,
    ),
  );
  const leafCount = 16;
  const leaves = new InstancedMesh(
    new SphereGeometry(1, 10, 8),
    new MeshStandardMaterial({ color: '#5f8f6a', roughness: 0.5 }),
    leafCount,
  );
  leaves.castShadow = true;
  const matrix = new Matrix4();
  for (let i = 0; i < leafCount; i++) {
    const ring = i < 10 ? 0 : 1;
    const angle = (i / (ring ? 6 : 10)) * Math.PI * 2 + ring * 0.4;
    const tilt = ring ? 0.5 : 1.0;
    const length = ring ? 0.028 : 0.04;
    const q = new Quaternion()
      .setFromAxisAngle(new Vector3(0, 1, 0), -angle)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -tilt));
    const offset = new Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(
      ring ? 0.012 : 0.026,
    );
    matrix.compose(
      new Vector3(potX, surface + 0.09 + ring * 0.012, potZ).add(offset),
      q,
      new Vector3(length, 0.012, 0.018),
    );
    leaves.setMatrixAt(i, matrix);
  }
  group.add(leaves);

  // Rubik's cube, not quite solved.
  const faces = [
    [
      '#c8102e',
      '#c8102e',
      '#009b48',
      '#c8102e',
      '#c8102e',
      '#c8102e',
      '#ffd500',
      '#c8102e',
      '#c8102e',
    ],
    [
      '#ff5800',
      '#ff5800',
      '#ff5800',
      '#0046ad',
      '#ff5800',
      '#ff5800',
      '#ff5800',
      '#ff5800',
      '#ffffff',
    ],
    Array<string>(9).fill('#ffffff'),
    Array<string>(9).fill('#ffd500'),
    [
      '#009b48',
      '#009b48',
      '#c8102e',
      '#009b48',
      '#009b48',
      '#009b48',
      '#009b48',
      '#ff5800',
      '#009b48',
    ],
    Array<string>(9).fill('#0046ad'),
  ].map((colors) => new MeshStandardMaterial({ map: cubeFaceTexture(colors), roughness: 0.35 }));
  const cube = makeMesh(new BoxGeometry(0.056, 0.056, 0.056), faces);
  cube.position.set(2.28, surface + 0.028, ROOM.backZ + 0.12);
  cube.rotation.y = 0.5;
  group.add(cube);

  // Little robot figure with glowing eyes.
  const robot = new Group();
  const shell = plastic('#c9ced8', 0.35);
  robot.add(place(box(0.05, 0.055, 0.035, shell, { radius: 0.006 }), 0, 0.045, 0));
  robot.add(place(box(0.045, 0.035, 0.035, shell, { radius: 0.008 }), 0, 0.093, 0));
  robot.add(place(box(0.012, 0.018, 0.012, shell), -0.015, 0.009, 0));
  robot.add(place(box(0.012, 0.018, 0.012, shell), 0.015, 0.009, 0));
  const eye = glow('#9fe8f0', 1.6);
  robot.add(
    place(
      makeMesh(new SphereGeometry(0.004, 8, 6), eye, { castShadow: false }),
      -0.009,
      0.095,
      0.018,
    ),
  );
  robot.add(
    place(
      makeMesh(new SphereGeometry(0.004, 8, 6), eye, { castShadow: false }),
      0.009,
      0.095,
      0.018,
    ),
  );
  robot.add(place(makeMesh(new CylinderGeometry(0.0015, 0.0015, 0.02, 6), shell), 0, 0.12, 0));
  robot.add(
    place(
      makeMesh(new SphereGeometry(0.004, 8, 6), glow('#ff6a7a', 1.2), { castShadow: false }),
      0,
      0.132,
      0,
    ),
  );
  robot.position.set(2.405, surface, ROOM.backZ + 0.11);
  robot.rotation.y = -0.35;
  group.add(robot);
  return group;
}

/**
 * An A4 sheet lying on the desk: folded in half once and flattened again, so
 * it tents along the crease, its long edges lifting where the printer curled
 * the page and one near corner dog-eared up. Built lying down, so it can be
 * placed and turned freely.
 */
function printout(): Group {
  const width = 0.21;
  const length = 0.297;
  const geometry = new PlaneGeometry(width, length, 32, 48).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / (width / 2);
    const z = position.getZ(i) / (length / 2);
    // The fold: a ridge across the middle, each half sagging a little
    // between it and its edge.
    const fold = 0.0055 * (1 - Math.abs(z)) ** 1.4;
    const curl = 0.0045 * Math.abs(x) ** 3;
    // The near right corner, turned up where it was thumbed.
    const corner = Math.max(0, x + z - 1.4);
    position.setY(i, 0.0004 + fold + curl + 0.05 * corner * corner);
  }
  geometry.computeVertexNormals();
  const sheet = makeMesh(
    geometry,
    new MeshStandardMaterial({
      map: printoutTexture(),
      color: '#f0eee8',
      roughness: 0.92,
      side: DoubleSide,
      envMapIntensity: 0.45,
    }),
  );
  return new Group().add(sheet);
}

/** Everything that makes the desk look lived in. */
function buildDeskProps(): Group {
  const group = new Group();
  const top = DESK.topY;

  group.add(place(mug(), 0.47, top, -1.8, [0, 0.35, 0]));

  const stand = place(headphoneStand(), 0.47, top, -1.55, [0, 0.35, 0]);
  group.add(stand, headphoneCable(stand));

  // Spinner cans: an unopened blue and a watermelon, and an empty blue on its side.
  group.add(place(can('original'), 1.93, top, -2.07, [0, -0.35, 0]));
  group.add(place(can('watermelon'), 1.915, top, -1.925, [0, -0.85, 0]));
  const fallen = can('original');
  fallen.rotation.set(0, 0.7, Math.PI / 2);
  // Rolled so the logo lies on top, towards the room.
  fallen.rotateY(1.2);
  group.add(place(fallen, 1.83, top + 0.0265, -1.55));

  group.add(place(buildDuck(), 1.36, top + 0.006, -1.9, [0, -0.5, 0]));

  group.add(place(notebook(), 0.73, top, -1.63, [0, 0.35, 0]));
  // The pen lies across the closed notebook.
  group.add(place(pen(), 0.74, top + 0.0162, -1.64, [0, 0.95, 0]));

  // The phone sits plugged into the charger lead that ends on the desk (power.ts):
  // its port lines up with the connector, so the metal plug is hidden inside it.
  group.add(place(phone(), 1.7771, top, -2.0279, [0, -2.0213, 0]));

  // A printout of the boot code, pushed back between the monitor and the cans.
  group.add(place(printout(), 1.555, top, -1.98, [0, 0.16, 0]));

  // Soft contact shadows, so the small things sit on the desk rather than
  // hovering over it: the mug, the cans (the fallen one along its length),
  // the duck and the notebook.
  const onDesk = top + 0.0006;
  const round = (diameter: number) =>
    contactShadow({ width: diameter, depth: diameter, radius: diameter / 2 });
  group.add(place(round(0.085), 0.47, onDesk, -1.8));
  group.add(place(round(0.068), 1.93, onDesk, -2.07));
  group.add(place(round(0.068), 1.915, onDesk, -1.925));
  group.add(
    place(
      contactShadow({ width: 0.13, depth: 0.03, radius: 0.015 }),
      1.7785,
      onDesk,
      -1.5065,
      [0, 0.7, 0],
    ),
  );
  group.add(
    place(
      contactShadow({ width: 0.075, depth: 0.065, radius: 0.03 }),
      1.36,
      onDesk,
      -1.9,
      [0, -0.5, 0],
    ),
  );
  group.add(
    place(
      contactShadow({ width: 0.15, depth: 0.212, radius: 0.005, strength: 0.5 }),
      0.73,
      onDesk,
      -1.63,
      [0, 0.35, 0],
    ),
  );
  return group;
}

/** The shelf's and the desk's props, a set at a time, so the loader can paint between them. */
export function propsParts(): (() => Object3D)[] {
  return [buildShelfProps, buildDeskProps];
}
