import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM, SHELF } from '@/intro/shared/layout';
import { glow, metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import {
  type BookSpec,
  canTexture,
  cubeFaceTexture,
  mugTexture,
  printoutTexture,
  spineTexture,
} from './propTextures';

const PAGES = new MeshStandardMaterial({ color: '#e6dfcc', roughness: 0.9 });

function book(spec: BookSpec, seed: number) {
  const cover = new MeshStandardMaterial({ color: spec.color, roughness: 0.6 });
  const spine = new MeshStandardMaterial({ map: spineTexture(spec, seed), roughness: 0.55 });
  // Box face order: +x, -x, +y, -y, +z (spine), -z.
  return makeMesh(new BoxGeometry(spec.width, spec.height, spec.depth), [
    cover,
    cover,
    PAGES,
    PAGES,
    spine,
    cover,
  ]);
}

const SHELF_BOOKS: BookSpec[] = [
  {
    title: 'OPERATING SYSTEMS',
    color: '#2f4b7c',
    ink: '#f1e6c8',
    width: 0.05,
    height: 0.245,
    depth: 0.18,
  },
  {
    title: 'COMPILERS',
    color: '#7c2f3a',
    ink: '#f6e9d0',
    width: 0.042,
    height: 0.235,
    depth: 0.17,
  },
  {
    title: 'LINUX KERNEL',
    color: '#1f1f24',
    ink: '#f2c14e',
    width: 0.036,
    height: 0.23,
    depth: 0.17,
  },
  {
    title: 'x86 ASSEMBLY',
    color: '#e0d6bf',
    ink: '#1b1b1b',
    width: 0.03,
    height: 0.22,
    depth: 0.16,
  },
  {
    title: 'WEBASSEMBLY',
    color: '#5b3ea6',
    ink: '#ffffff',
    width: 0.028,
    height: 0.215,
    depth: 0.15,
  },
  { title: 'NETWORKING', color: '#2d6a4f', ink: '#f1f1e6', width: 0.04, height: 0.24, depth: 0.17 },
];

const DESK_BOOKS: BookSpec[] = [
  { title: 'ALGORITHMS', color: '#b5452b', ink: '#fff1db', width: 0.2, height: 0.05, depth: 0.25 },
  {
    title: 'THE C LANGUAGE',
    color: '#f2efe6',
    ink: '#1d3c8f',
    width: 0.18,
    height: 0.022,
    depth: 0.235,
  },
  { title: 'RUST', color: '#2b2b30', ink: '#e8773a', width: 0.19, height: 0.035, depth: 0.23 },
];

function buildShelfProps(): Group {
  const group = new Group();
  const surface = SHELF.y + 0.0125;
  let x = SHELF.minX + 0.05;
  SHELF_BOOKS.forEach((spec, index) => {
    const mesh = book(spec, 100 + index);
    const lean = index === SHELF_BOOKS.length - 1 ? -0.16 : 0;
    mesh.position.set(
      x + spec.width / 2,
      surface + spec.height / 2,
      ROOM.backZ + 0.02 + spec.depth / 2,
    );
    mesh.rotation.z = lean;
    if (lean) mesh.position.x += 0.02;
    group.add(mesh);
    x += spec.width + 0.002;
  });

  // Succulent in a pot.
  const potX = 2.08;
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
  cube.position.set(2.22, surface + 0.028, ROOM.backZ + 0.12);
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
  robot.position.set(2.36, surface, ROOM.backZ + 0.11);
  robot.rotation.y = -0.35;
  group.add(robot);
  return group;
}

function mug(): Group {
  const group = new Group();
  const ceramic = new MeshStandardMaterial({ color: '#1d2230', roughness: 0.25 });
  const printed = new MeshStandardMaterial({ map: mugTexture(), roughness: 0.25 });
  const inner = new MeshStandardMaterial({ color: '#e9e5dc', roughness: 0.3, side: DoubleSide });
  group.add(
    place(makeMesh(new CylinderGeometry(0.041, 0.039, 0.095, 32, 1, true), printed), 0, 0.0475, 0),
  );
  group.add(
    place(makeMesh(new CylinderGeometry(0.037, 0.036, 0.09, 32, 1, true), inner), 0, 0.05, 0),
  );
  group.add(place(makeMesh(new CylinderGeometry(0.039, 0.039, 0.004, 32), ceramic), 0, 0.002, 0));
  const rim = makeMesh(new TorusGeometry(0.039, 0.002, 8, 32), inner);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.095;
  group.add(rim);
  group.add(
    place(
      makeMesh(
        new CylinderGeometry(0.036, 0.036, 0.002, 32),
        new MeshStandardMaterial({ color: '#1a0e07', roughness: 0.08 }),
      ),
      0,
      0.07,
      0,
    ),
  );
  const handle = makeMesh(new TorusGeometry(0.025, 0.007, 10, 20, Math.PI * 1.2), ceramic);
  handle.rotation.z = -Math.PI * 0.6;
  handle.position.set(0.042, 0.05, 0);
  group.add(handle);
  return group;
}

function can(base: string, accent: string, name: string): Group {
  const group = new Group();
  const aluminium = metal('#b9bcc2', 0.3);
  const wrap = new MeshStandardMaterial({
    map: canTexture(base, accent, name),
    metalness: 0.55,
    roughness: 0.32,
  });
  group.add(
    place(makeMesh(new CylinderGeometry(0.033, 0.033, 0.15, 32, 1, true), wrap), 0, 0.085, 0),
  );
  group.add(place(makeMesh(new CylinderGeometry(0.028, 0.033, 0.012, 32), aluminium), 0, 0.166, 0));
  group.add(place(makeMesh(new CylinderGeometry(0.033, 0.026, 0.01, 32), aluminium), 0, 0.005, 0));
  return group;
}

function headphones(): Group {
  const group = new Group();
  const shell = plastic('#16161a', 0.4);
  const pad = new MeshStandardMaterial({ color: '#232329', roughness: 0.85 });
  const band = makeMesh(new TorusGeometry(0.085, 0.011, 12, 40, Math.PI), shell);
  group.add(band);
  for (const side of [-1, 1]) {
    const cup = makeMesh(new CylinderGeometry(0.048, 0.048, 0.034, 32), shell);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.09, -0.02, 0);
    group.add(cup);
    const cushion = makeMesh(new TorusGeometry(0.036, 0.013, 10, 28), pad);
    cushion.rotation.y = Math.PI / 2;
    cushion.position.set(side * 0.07, -0.02, 0);
    group.add(cushion);
    group.add(
      place(
        makeMesh(new SphereGeometry(0.006, 8, 6), metal('#9a9ca3', 0.3), { castShadow: false }),
        side * 0.108,
        -0.02,
        0,
      ),
    );
  }
  return group;
}

function duck(): Group {
  const group = new Group();
  const yellow = plastic('#ffcf2e', 0.35);
  const body = makeMesh(new SphereGeometry(1, 20, 14), yellow);
  body.scale.set(0.032, 0.026, 0.04);
  body.position.y = 0.022;
  group.add(body);
  group.add(place(makeMesh(new SphereGeometry(0.02, 20, 14), yellow), 0, 0.055, 0.016));
  const beak = makeMesh(new ConeGeometry(0.009, 0.02, 12), plastic('#ff7a1a', 0.4));
  beak.rotation.x = Math.PI / 2;
  beak.scale.set(1.3, 1, 0.5);
  beak.position.set(0, 0.052, 0.04);
  group.add(beak);
  const eye = plastic('#101010', 0.2);
  group.add(place(makeMesh(new SphereGeometry(0.003, 8, 6), eye), -0.008, 0.062, 0.033));
  group.add(place(makeMesh(new SphereGeometry(0.003, 8, 6), eye), 0.008, 0.062, 0.033));
  const tail = makeMesh(new ConeGeometry(0.012, 0.025, 10), yellow);
  tail.rotation.x = -1.1;
  tail.position.set(0, 0.035, -0.038);
  group.add(tail);
  return group;
}

function printout(): ReturnType<typeof makeMesh> {
  const geometry = new PlaneGeometry(0.21, 0.28, 8, 10);
  const rng = createRng(4);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++)
    position.setZ(i, rng() * 0.004 + Math.abs(position.getX(i)) * 0.02);
  geometry.computeVertexNormals();
  const sheet = makeMesh(
    geometry,
    new MeshStandardMaterial({ map: printoutTexture(), roughness: 0.9, side: DoubleSide }),
    {
      castShadow: false,
    },
  );
  sheet.rotation.x = -Math.PI / 2;
  return sheet;
}

/** Everything that makes the desk look lived in. */
function buildDeskProps(): Group {
  const group = new Group();
  const top = DESK.topY;

  group.add(place(mug(), 0.47, top, -1.8, [0, 2.2, 0]));

  const stack = new Group();
  let y = 0;
  DESK_BOOKS.forEach((spec, index) => {
    const mesh = book(spec, 200 + index);
    mesh.position.y = y + spec.height / 2;
    mesh.rotation.y = (index - 1) * 0.06;
    stack.add(mesh);
    y += spec.height;
  });
  group.add(place(stack, 0.78, top, -2.03, [0, -0.08, 0]));

  const phones = headphones();
  phones.rotation.set(-Math.PI / 2 + 0.25, 0, 0.5);
  group.add(place(phones, 0.6, top + 0.035, -1.52));

  group.add(place(can('#0c2a3f', '#26d1ff', 'VOLT'), 1.9, top, -2.04));
  group.add(place(can('#1a1a1a', '#c7ff3a', 'BYTE'), 1.86, top, -1.93, [0, 1.2, 0]));
  const fallen = can('#3a0d24', '#ff4f8b', 'VOLT');
  fallen.rotation.set(0, 0.7, Math.PI / 2);
  group.add(place(fallen, 1.83, top + 0.033, -1.55));

  group.add(place(duck(), 1.36, top + 0.006, -1.9, [0, -0.5, 0]));

  // Notebook with a pen.
  const notebook = new Group();
  notebook.add(
    place(box(0.15, 0.012, 0.21, plastic('#20242e', 0.7), { radius: 0.003 }), 0, 0.006, 0),
  );
  notebook.add(place(box(0.14, 0.009, 0.2, PAGES), 0.004, 0.006, 0));
  const pen = makeMesh(new CylinderGeometry(0.0045, 0.0045, 0.14, 12), plastic('#d23a3a', 0.3));
  pen.rotation.set(0, 0, Math.PI / 2);
  pen.position.set(0.01, 0.017, 0.03);
  notebook.add(pen);
  group.add(place(notebook, 0.73, top, -1.63, [0, 0.35, 0]));

  const phone = box(
    0.075,
    0.008,
    0.155,
    new MeshStandardMaterial({ color: '#101114', roughness: 0.25, metalness: 0.3 }),
    {
      radius: 0.004,
    },
  );
  group.add(place(phone, 1.73, top + 0.004, -1.74, [0, -0.3, 0]));

  group.add(place(printout(), 1.6, top + 0.002, -2.06, [0, 0, 0]));
  return group;
}

export function buildProps(): Group {
  const group = new Group();
  group.name = 'props';
  group.add(buildShelfProps(), buildDeskProps());
  return group;
}
