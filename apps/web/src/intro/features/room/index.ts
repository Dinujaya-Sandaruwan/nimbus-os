import { Group } from 'three';

import { ROOM, SCONCE, WINDOW } from '@/intro/shared/layout';
import type { GlowPanel } from '@/intro/shared/render/environment';
import type { Quality } from '@/intro/shared/render/quality';

import { BEDSIDE_LAMP, buildBed } from './bed';
import { buildClock } from './clock';
import { buildClutter } from './clutter';
import { buildDecor } from './decor';
import { buildDoor } from './door';
import { buildFurniture } from './furniture';
import { buildLighting } from './lighting';
import { buildPoster } from './poster';
import { buildProps } from './props';
import { buildSconce } from './sconce';
import { buildShell } from './shell';
import { buildWardrobe } from './wardrobe';
import { buildWindow } from './window';

/** Where the room's bright things are, for the baked reflection map. */
const ENV_PANELS: GlowPanel[] = [
  {
    color: '#ffb066',
    intensity: 1.6,
    position: [SCONCE.x, SCONCE.y, SCONCE.z],
    size: [0.18, 0.14],
  },
  { color: '#ffb36b', intensity: 3, position: [0.84, 1.3, -1.76], size: [0.2, 0.2] },
  {
    color: '#5c6fae',
    intensity: 1,
    position: [ROOM.minX, WINDOW.y, WINDOW.z],
    size: [WINDOW.width, WINDOW.height],
  },
  { color: '#ffb066', intensity: 1.4, position: BEDSIDE_LAMP, size: [0.22, 0.16] },
];

/** Room build steps, so the loader can report progress between them. */
export function roomSteps(quality: Quality) {
  const group = new Group();
  group.name = 'room';
  const clock = buildClock();
  let lampLight: ReturnType<typeof buildFurniture>['lampLight'] | undefined;

  const steps: [label: string, run: () => void][] = [
    ['Putting up walls', () => group.add(buildShell(), buildPoster(), buildWindow())],
    ['Wiring the lights', () => group.add(buildLighting(quality), buildSconce())],
    [
      'Assembling the desk',
      () => {
        const furniture = buildFurniture(quality);
        lampLight = furniture.lampLight;
        group.add(furniture.group, clock.group);
      },
    ],
    ['Making the bed', () => group.add(buildBed())],
    ['Furnishing the room', () => group.add(buildDoor(), buildWardrobe(), buildDecor())],
    ['Making a mess', () => group.add(buildProps(), buildClutter())],
  ];

  return {
    group,
    steps,
    envPanels: ENV_PANELS,
    get lampLight() {
      return lampLight;
    },
    update(): void {
      clock.update();
    },
  };
}

export type Room = ReturnType<typeof roomSteps>;
