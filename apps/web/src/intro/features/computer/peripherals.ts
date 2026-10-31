import {
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { DESK, MONITOR, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';

const U = 0.019;

type Row = (number | [gap: number])[];

/** Tenkeyless layout in key units; `[n]` is an n-unit gap. */
const ROWS: Row[] = [
  [1, [1], 1, 1, 1, 1, [0.5], 1, 1, 1, 1, [0.5], 1, 1, 1, 1, [0.25], 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, [0.25], 1, 1, 1],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5, [0.25], 1, 1, 1],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75, [1.25], 1],
  [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25, [0.25], 1, 1, 1],
];
const WIDTH_UNITS = 18.25;

function buildKeyboard() {
  const group = new Group();
  const width = WIDTH_UNITS * U + 0.014;
  const depth = 6.5 * U + 0.014;
  const frame = new MeshStandardMaterial({ color: '#17181c', roughness: 0.35, metalness: 0.7 });
  group.add(place(box(width, 0.018, depth, frame, { radius: 0.004 }), 0, 0.009, 0));

  // Switch plate: the backlight shows through the gaps between keycaps.
  const backlight = new MeshStandardMaterial({
    color: '#0b0b0e',
    roughness: 0.6,
    emissive: new Color('#7a6bff'),
    emissiveIntensity: 0,
  });
  group.add(
    place(box(width - 0.01, 0.002, depth - 0.01, backlight, { castShadow: false }), 0, 0.0185, 0),
  );

  const keys: { x: number; z: number; w: number }[] = [];
  ROWS.forEach((row, r) => {
    let cursor = 0;
    const z = (r === 0 ? 0 : r + 0.5) * U;
    for (const item of row) {
      if (Array.isArray(item)) {
        cursor += item[0];
        continue;
      }
      keys.push({ x: (cursor + item / 2) * U, z, w: item });
      cursor += item;
    }
  });

  const caps = new InstancedMesh(
    new RoundedBoxGeometry(1, 1, 1, 2, 0.12),
    new MeshStandardMaterial({ color: '#1f2026', roughness: 0.62 }),
    keys.length,
  );
  caps.castShadow = true;
  caps.receiveShadow = true;
  const matrix = new Matrix4();
  const flat = new Quaternion();
  const originX = (-WIDTH_UNITS * U) / 2;
  const originZ = (-6.5 * U) / 2 + U / 2;
  keys.forEach((key, index) => {
    // Sculpted rows: each row sits a touch higher towards the back.
    const lift = (5 - Math.min(key.z / U, 5)) * 0.0005;
    matrix.compose(
      new Vector3(originX + key.x, 0.025 + lift, originZ + key.z),
      flat,
      new Vector3(key.w * U - 0.0025, 0.01, U - 0.0025),
    );
    caps.setMatrixAt(index, matrix);
  });
  group.add(caps);
  return { group, backlight };
}

function buildMouse(strips: MeshBasicMaterial[]) {
  const group = new Group();
  const shell = new MeshStandardMaterial({ color: '#141519', roughness: 0.4 });
  const body = makeMesh(new SphereGeometry(1, 32, 20), shell);
  body.scale.set(0.031, 0.021, 0.06);
  body.position.set(0, 0.002, 0);
  group.add(body);
  const wheel = makeMesh(
    new CylinderGeometry(0.0055, 0.0055, 0.005, 16).rotateZ(Math.PI / 2),
    new MeshStandardMaterial({ color: '#2d2f36', roughness: 0.7 }),
    { castShadow: false },
  );
  wheel.position.set(0, 0.021, 0.028);
  group.add(wheel);
  const logo = new MeshBasicMaterial({ color: new Color('#050507') });
  strips.push(logo);
  group.add(
    place(box(0.012, 0.002, 0.012, logo, { castShadow: false, radius: 0.004 }), 0, 0.0185, -0.028),
  );
  return group;
}

export function buildPeripherals() {
  const group = new Group();
  group.name = 'peripherals';
  const strips: MeshBasicMaterial[] = [];
  const top = DESK.topY;

  group.add(
    place(
      box(0.86, 0.003, 0.36, new MeshStandardMaterial({ color: '#101115', roughness: 0.95 }), {
        castShadow: false,
        radius: 0.0012,
      }),
      1.26,
      top + 0.0015,
      -1.63,
    ),
  );

  const keyboard = buildKeyboard();
  keyboard.group.position.set(MONITOR.x - 0.02, top + 0.003, -1.63);
  keyboard.group.rotation.x = 0.04;
  group.add(keyboard.group);

  group.add(place(buildMouse(strips), 1.55, top + 0.003, -1.6, [0, -0.12, 0]));

  // Coiled keyboard cable disappearing behind the monitor.
  group.add(
    tube(
      [
        new Vector3(MONITOR.x - 0.08, top + 0.012, -1.7),
        new Vector3(MONITOR.x - 0.1, top + 0.006, -1.78),
        new Vector3(MONITOR.x - 0.05, top + 0.006, -1.9),
        new Vector3(MONITOR.x - 0.02, top + 0.006, ROOM.backZ + 0.06),
      ],
      0.0028,
      new MeshStandardMaterial({ color: '#1b1c22', roughness: 0.7 }),
      { segments: 32, radialSegments: 6 },
    ),
  );
  return { group, backlight: keyboard.backlight, strips };
}
