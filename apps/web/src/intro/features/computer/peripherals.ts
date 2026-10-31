import { Group, type MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three';

import { DESK, MONITOR, ROOM } from '@/intro/shared/layout';
import { place, tube } from '@/intro/shared/render/meshes';

import { buildKeyboard } from './keyboard';
import { buildMouse } from './mouse';
import { buildDeskMat } from './peripheralsMat';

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

  group.add(place(buildDeskMat(), 1.26, top, -1.63));

  const keyboard = buildKeyboard();
  keyboard.group.position.set(MONITOR.x - 0.02, top + 0.003, -1.63);
  group.add(keyboard.group);
  const plug = keyboard.cableStart.clone().add(keyboard.group.position);

  group.add(place(buildMouse(strips), 1.55, top + 0.003, -1.6, [0, -0.12, 0]));

  // Coiled keyboard cable, out of the plug in the back of the board and behind the monitor.
  const cableX = MONITOR.x - 0.1;
  const coilStart = new Vector3(cableX, top + 0.0105, -1.77);
  const coiled = coil(coilStart, 0.1, 13, 0.0068);
  group.add(
    tube(
      [
        plug,
        new Vector3(plug.x, plug.y - 0.0006, plug.z - 0.006),
        new Vector3(cableX, top + 0.009, -1.75),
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
