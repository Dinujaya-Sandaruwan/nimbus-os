import {
  Color,
  CylinderGeometry,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

import { DESK, MONITOR, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { buildKeyboard } from './keyboard';

const MAT = { width: 0.86, depth: 0.36 };

/**
 * Mouse body: a sphere pulled into a mouse, flat underneath, highest just
 * behind the middle under the palm and narrowing towards the buttons (-z).
 */
function mouseBody(): SphereGeometry {
  const geometry = new SphereGeometry(1, 48, 32);
  const position = geometry.attributes.position;
  if (!position) return geometry;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const front = -z;
    const width = 0.031 * (1 - 0.13 * front);
    const hump = (front + 0.25) / 1.25;
    const height = y > 0 ? 0.024 * (1 - 0.6 * hump * hump) : 0.005;
    position.setXYZ(i, x * width, y * height, z * 0.062);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function buildMouse(strips: MeshBasicMaterial[]) {
  const group = new Group();
  // Off-white like the keycaps: the two came as a set.
  const shell = new MeshStandardMaterial({ color: '#d6d2c9', roughness: 0.55 });
  const body = makeMesh(mouseBody(), shell);
  body.position.y = 0.005;
  group.add(body);
  const wheel = makeMesh(
    new CylinderGeometry(0.0055, 0.0055, 0.0045, 20).rotateZ(Math.PI / 2),
    new MeshStandardMaterial({ color: '#3a3b41', roughness: 0.8 }),
    { castShadow: false },
  );
  wheel.position.set(0, 0.0265, -0.03);
  group.add(wheel);
  const logo = new MeshBasicMaterial({ color: new Color('#8f8c86') });
  strips.push(logo);
  group.add(
    place(
      box(0.01, 0.001, 0.01, logo, { castShadow: false, radius: 0.004 }),
      0,
      0.0285,
      0.016,
      [-0.12, 0, 0],
    ),
  );
  return group;
}

/** Charcoal felt with a stitched edge, as on a cloth desk mat. */
function matTexture() {
  const width = 1024;
  const height = Math.round((width * MAT.depth) / MAT.width);
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#2b2c31';
  ctx.fillRect(0, 0, width, height);
  // Woven fibre: fine light and dark flecks.
  const rng = createRng(77);
  for (let i = 0; i < 26000; i++) {
    const light = rng() > 0.5;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(rng() * width, rng() * height, 1 + rng() * 2, 1);
  }
  // Wear where the palm and the mouse rest.
  const wear = ctx.createRadialGradient(
    width * 0.67,
    height * 0.55,
    0,
    width * 0.67,
    height * 0.55,
    130,
  );
  wear.addColorStop(0, 'rgba(255,255,255,0.05)');
  wear.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, width, height);
  // Stitched binding: a fine, tight thread just inside the edge, close to the felt's colour.
  ctx.strokeStyle = '#46484e';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 2.5]);
  ctx.strokeRect(5, 5, width - 10, height - 10);
  return canvasTexture(canvas);
}

/** Points of a coiled cable: a helix wound along -z, sitting on the desk. */
function coil(start: Vector3, length: number, turns: number, radius: number): Vector3[] {
  const points: Vector3[] = [];
  const steps = turns * 12;
  for (let i = 0; i <= steps; i++) {
    const a = (i / 12) * Math.PI * 2;
    points.push(
      new Vector3(
        start.x + Math.cos(a) * radius,
        start.y + Math.sin(a) * radius,
        start.z - (i / steps) * length,
      ),
    );
  }
  return points;
}

export function buildPeripherals() {
  const group = new Group();
  group.name = 'peripherals';
  const strips: MeshBasicMaterial[] = [];
  const top = DESK.topY;

  group.add(
    place(
      box(
        MAT.width,
        0.003,
        MAT.depth,
        new MeshStandardMaterial({ map: matTexture(), roughness: 0.95 }),
        { castShadow: false, radius: 0.0012 },
      ),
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

  // Coiled keyboard cable, out of the back of the board and behind the monitor.
  const cableX = MONITOR.x - 0.1;
  const coilStart = new Vector3(cableX, top + 0.0105, -1.77);
  const coiled = coil(coilStart, 0.1, 13, 0.0068);
  group.add(
    tube(
      [
        new Vector3(MONITOR.x - 0.08, top + 0.012, -1.705),
        new Vector3(cableX, top + 0.008, -1.74),
        ...coiled,
        new Vector3(cableX + 0.02, top + 0.006, -1.9),
        new Vector3(MONITOR.x - 0.02, top + 0.004, ROOM.backZ + 0.06),
      ],
      0.0024,
      new MeshStandardMaterial({ color: '#34353a', roughness: 0.6 }),
      { segments: 900, radialSegments: 6 },
    ),
  );
  return { group, backlight: keyboard.backlight, strips };
}
