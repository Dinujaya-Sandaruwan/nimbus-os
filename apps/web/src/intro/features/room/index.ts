import { Group } from 'three';

import { DESK, NEON, ROOM, SHELF } from '@/intro/shared/layout';
import type { GlowPanel } from '@/intro/shared/render/environment';
import type { Quality } from '@/intro/shared/render/quality';

import { buildClutter } from './clutter';
import { buildFurniture } from './furniture';
import { buildLighting, SHELF_LED_WIDTH } from './lighting';
import { buildNeonSign } from './neon';
import { buildPoster } from './poster';
import { buildProps } from './props';
import { buildShell } from './shell';

/** Where the room's bright things are, for the baked reflection map. */
const ENV_PANELS: GlowPanel[] = [
  {
    color: '#cfdcff',
    intensity: 2,
    position: [(SHELF.minX + SHELF.maxX) / 2, SHELF.y - 0.02, ROOM.backZ + SHELF.depth - 0.05],
    size: [SHELF_LED_WIDTH, 0.03],
  },
  { color: '#ffb36b', intensity: 3, position: [0.84, 1.3, -1.76], size: [0.2, 0.2] },
  {
    color: '#35e8ff',
    intensity: 2.5,
    position: [NEON.x - 0.1, NEON.y, ROOM.backZ],
    size: [0.4, 0.2],
  },
  {
    color: '#ff3fcf',
    intensity: 2,
    position: [NEON.x + 0.05, NEON.y, ROOM.backZ],
    size: [0.12, 0.25],
  },
  {
    color: '#8a4dff',
    intensity: 1.2,
    position: [(DESK.minX + DESK.maxX) / 2, DESK.topY + 0.3, ROOM.backZ],
    size: [1.6, 0.5],
  },
];

/** Room build steps, so the loader can report progress between them. */
export function roomSteps(quality: Quality) {
  const group = new Group();
  group.name = 'room';
  const neon = buildNeonSign();
  let lampLight: ReturnType<typeof buildFurniture>['lampLight'] | undefined;

  const steps: [label: string, run: () => void][] = [
    ['Putting up walls', () => group.add(buildShell(), buildPoster())],
    ['Wiring the lights', () => group.add(buildLighting(quality))],
    [
      'Assembling the desk',
      () => {
        const furniture = buildFurniture(quality);
        lampLight = furniture.lampLight;
        group.add(furniture.group, neon.group);
      },
    ],
    ['Making a mess', () => group.add(buildProps(), buildClutter())],
  ];

  return {
    group,
    steps,
    envPanels: ENV_PANELS,
    get lampLight() {
      return lampLight;
    },
    update(elapsed: number): void {
      neon.update(elapsed);
    },
  };
}

export type Room = ReturnType<typeof roomSteps>;
