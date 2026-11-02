import { Group, type Object3D, type PerspectiveCamera } from 'three';

import { ROOM, SCONCE, WINDOW } from '@/intro/shared/layout';
import { allOf, type Daylight } from '@/intro/shared/render/daylight';
import type { GlowPanel } from '@/intro/shared/render/environment';
import type { Quality } from '@/intro/shared/render/quality';

import { BEDSIDE_LAMP, buildBed } from './bed';
import { buildClock } from './clock';
import { clutterParts } from './clutter';
import { decorParts } from './decor';
import { buildDoor } from './door';
import { buildFurniture } from './furniture';
import { buildLighting } from './lighting';
import { buildPoster } from './poster';
import { propsParts } from './props';
import { buildSconce } from './sconce';
import { buildShell } from './shell';
import { buildWardrobe } from './wardrobe';
import { buildWindow } from './window';

/** Where the room's bright things are at night, for the baked reflection map. */
const NIGHT_PANELS: GlowPanel[] = [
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

/** By day the window is the only bright thing in the room. */
const DAY_PANELS: GlowPanel[] = [
  {
    color: '#eef3fb',
    intensity: 6,
    position: [ROOM.minX, WINDOW.y, WINDOW.z],
    size: [WINDOW.width, WINDOW.height],
  },
  {
    color: '#f3e3c8',
    intensity: 1.2,
    position: [-0.6, 0.02, -0.4],
    size: [1.4, 1],
  },
];

/**
 * Room build steps, so the loader can report progress between them. Each is
 * kept short: a step blocks the page while it runs.
 */
export function roomSteps(quality: Quality) {
  const group = new Group();
  group.name = 'room';
  const clock = buildClock();
  const daylights: Daylight[] = [];
  /** Sways the curtains and drifts the clouds, once the window is built. */
  let animateWindow = (_seconds: number): void => undefined;
  const take = ({ group: part, daylight }: { group: Group; daylight: Daylight }): Group => {
    daylights.push(daylight);
    return part;
  };
  /**
   * One step per piece of a named part of the room. The part joins the room
   * with its first piece, so the room's children keep their order.
   */
  const pieces = (name: string, label: string, builds: (() => Object3D)[]) => {
    const part = new Group();
    part.name = name;
    return builds.map((build, index): [string, () => void] => [
      label,
      () => {
        if (index === 0) group.add(part);
        part.add(build());
      },
    ]);
  };

  const steps: [label: string, run: () => void][] = [
    [
      'Putting up walls',
      () => {
        group.add(buildShell(), buildPoster());
      },
    ],
    [
      'Putting up walls',
      () => {
        const window = buildWindow(quality);
        animateWindow = window.animate;
        group.add(take(window));
      },
    ],
    ['Wiring the lights', () => group.add(take(buildLighting(quality)), take(buildSconce()))],
    [
      'Assembling the desk',
      () => {
        group.add(take(buildFurniture(quality)), clock.group);
      },
    ],
    ['Making the bed', () => group.add(take(buildBed(quality)))],
    ['Furnishing the room', () => group.add(buildDoor(), buildWardrobe())],
    ...pieces('decor', 'Furnishing the room', decorParts()),
    ...pieces('props', 'Making a mess', propsParts()),
    ...pieces('clutter', 'Making a mess', clutterParts()),
  ];

  return {
    group,
    steps,
    envPanels: { night: NIGHT_PANELS, day: DAY_PANELS },
    /** Sets every light and view in the room for a time of day, 0 night to 1 day. */
    setDaylight(t: number): void {
      allOf(...daylights)(t);
    },
    /**
     * Per frame: `now` is the time the wall clock shows, and `seconds` how
     * long the curtains have swayed and the clouds drifted. The caller only
     * advances `seconds` while the room is moving, so at rest they hold still
     * rather than jump each time the clock ticks.
     */
    update(now: Date, seconds: number): void {
      clock.update(now);
      animateWindow(seconds);
    },
    /** How long the wall clock's second hand looks on screen, in CSS pixels; 0 out of view. */
    secondHandPixels: (camera: PerspectiveCamera, height: number): number =>
      clock.secondHandPixels(camera, height),
  };
}

export type Room = ReturnType<typeof roomSteps>;
