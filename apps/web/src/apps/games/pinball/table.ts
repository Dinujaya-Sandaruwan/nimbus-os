/**
 * The Space Pinball table: its walls, posts, bumpers and targets for the
 * physics, and the inserts (lamps) printed on it. Units are the game's
 * own; the table is portrait, with the score display on the apron below.
 */

export const WIDTH = 420;
export const HEIGHT = 800;
/** Where the playfield ends and the apron (and score display) begins. */
export const APRON_Y = 740;
/** Below this the ball has drained. */
export const DRAIN_Y = 772;

export const BALL_RADIUS = 9;

/** The top arch that joins the side walls. */
export const ARCH = { x: 212, y: 212, r: 200 };
export const LEFT_WALL = 12;
export const RIGHT_WALL = 412;
/** The plunger lane lies between this wall and the right wall. */
export const LANE_WALL = 388;
export const LANE_TOP = 262;
export const LANE_X = (LANE_WALL + RIGHT_WALL) / 2;

export const PLUNGER_REST = 700;
export const PLUNGER_TRAVEL = 30;

/** The one-way gate at the top of the plunger lane. */
export const GATE = { ax: 412, ay: 234, bx: 390, by: 258 };

export type WallKind = 'rail' | 'rubber' | 'sling' | 'guide';

export interface Wall {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Half the wall's thickness. */
  r: number;
  bounce: number;
  kind: WallKind;
  /** For slings: 0 left, 1 right. */
  index?: number;
}

export interface Post {
  x: number;
  y: number;
  r: number;
  bounce: number;
}

function chain(points: number[][], r: number, bounce: number, kind: WallKind): Wall[] {
  const walls: Wall[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    walls.push({ ax: a[0] ?? 0, ay: a[1] ?? 0, bx: b[0] ?? 0, by: b[1] ?? 0, r, bounce, kind });
  }
  return walls;
}

/** Points along the arch, left to right. */
export const ARCH_POINTS: number[][] = Array.from({ length: 41 }, (_, i) => {
  const angle = Math.PI + (i / 40) * Math.PI;
  return [ARCH.x + Math.cos(angle) * ARCH.r, ARCH.y + Math.sin(angle) * ARCH.r];
});

/** Mirrors a point across the playfield's centre line. */
const CENTER = 200;
const mirror = (points: number[][]) => points.map(([x = 0, y = 0]) => [CENTER * 2 - x, y]);

export const ORBIT_WALL = [
  [52, 440],
  [52, 206],
];
/** Turns a ball coming down the orbit into the left inlane. */
export const ORBIT_EXIT = [
  [LEFT_WALL, 468],
  [50, 514],
];
export const INLANE_LEFT = [
  [42, 544],
  [42, 614],
  [108, 660],
];
export const INLANE_RIGHT = mirror(INLANE_LEFT);
/** Slingshot corners: top, bottom, and the corner by the flipper. */
export const SLING_LEFT = [
  [70, 536],
  [70, 602],
  [106, 626],
];
export const SLING_RIGHT = mirror(SLING_LEFT);
/** The guides between the top rollover lanes. */
export const LANE_GUIDES = [125, 175, 225, 275];
export const LANE_GUIDE_TOP = 64;
export const LANE_GUIDE_BOTTOM = 100;
/** The rollover switches sit across the lanes at this height. */
export const ROLLOVER_Y = 84;

function sling(points: number[][], index: number): Wall[] {
  const [top = [0, 0], bottom = [0, 0], corner = [0, 0]] = points;
  const walls = [
    ...chain([top, bottom, corner], 3, 0.55, 'rubber'),
    ...chain([corner, top], 3, 0.6, 'sling'),
  ];
  for (const wall of walls) if (wall.kind === 'sling') wall.index = index;
  return walls;
}

export const WALLS: Wall[] = [
  ...chain(
    [[LEFT_WALL, DRAIN_Y + 20], [LEFT_WALL, ARCH.y], ...ARCH_POINTS, [RIGHT_WALL, DRAIN_Y + 20]],
    0,
    0.35,
    'rail',
  ),
  ...chain(
    [
      [LANE_WALL, LANE_TOP],
      [LANE_WALL, DRAIN_Y + 20],
    ],
    2,
    0.3,
    'guide',
  ),
  ...chain(ORBIT_WALL, 3, 0.4, 'guide'),
  ...chain(ORBIT_EXIT, 3, 0.3, 'guide'),
  ...chain(INLANE_LEFT, 3, 0.35, 'guide'),
  ...chain(INLANE_RIGHT, 3, 0.35, 'guide'),
  ...LANE_GUIDES.flatMap((x) =>
    chain(
      [
        [x, LANE_GUIDE_TOP],
        [x, LANE_GUIDE_BOTTOM],
      ],
      3,
      0.45,
      'rubber',
    ),
  ),
  ...sling(SLING_LEFT, 0),
  ...sling(SLING_RIGHT, 1),
];

/** Rubber posts at the tops of the inlane guides. */
export const POSTS: Post[] = [
  { x: 42, y: 544, r: 4, bounce: 0.55 },
  { x: 358, y: 544, r: 4, bounce: 0.55 },
];

export const BUMPERS = [
  { x: 150, y: 165, r: 20 },
  { x: 250, y: 165, r: 20 },
  { x: 200, y: 228, r: 20 },
];
export const BUMPER_COLORS = ['#ff4f8b', '#35c8ff', '#ffc53d'];

/** Drop targets on the face of the orbit wall; each is a short capsule. */
export const TARGETS = [262, 286, 310, 334].map((y) => ({
  ax: 56,
  ay: y + 3,
  bx: 56,
  by: y + 19,
  r: 4,
}));

export const SPINNER = { y: 392, left: LEFT_WALL, right: 52 };
export const SAUCER = { x: 338, y: 392, r: 11 };
/** Rollover switches at the tops of the in- and outlanes. */
export const LOWER_LANES_Y = 600;

export interface FlipperSpec {
  x: number;
  y: number;
  length: number;
  /** Radius at the pivot and at the tip. */
  base: number;
  tip: number;
  rest: number;
  up: number;
}

const FLIPPER_LENGTH = 72;
const FLIPPER_REST = 0.48;
const FLIPPER_UP = -0.44;

export const FLIPPERS: FlipperSpec[] = [
  {
    x: 118,
    y: 674,
    length: FLIPPER_LENGTH,
    base: 9,
    tip: 5,
    rest: FLIPPER_REST,
    up: FLIPPER_UP,
  },
  {
    x: 282,
    y: 674,
    length: FLIPPER_LENGTH,
    base: 9,
    tip: 5,
    rest: Math.PI - FLIPPER_REST,
    up: Math.PI - FLIPPER_UP,
  },
];

export const RANKS = ['CADET', 'ENSIGN', 'LIEUTENANT', 'CAPTAIN', 'COMMANDER', 'ADMIRAL'];
export const RANK_SHORT = ['CDT', 'ENS', 'LT', 'CPT', 'CMD', 'ADM'];

export interface Mission {
  name: string;
  short: string;
  hint: string;
  /** How many at the first rank; more are needed at each rank after. */
  goal: number;
  more: number;
}

export const MISSIONS: Mission[] = [
  { name: 'BUMPER BLITZ', short: 'BMP', hint: 'HIT BUMPERS', goal: 15, more: 5 },
  { name: 'TARGET PRACTICE', short: 'TGT', hint: 'DROP TARGETS', goal: 6, more: 2 },
  { name: 'ORBIT RUN', short: 'ORB', hint: 'SHOOT THE ORBIT', goal: 2, more: 1 },
  { name: 'DOCKING', short: 'DCK', hint: 'SHOOT THE SAUCER', goal: 2, more: 1 },
  { name: 'LANE SWEEP', short: 'LNE', hint: 'LIGHT TOP LANES', goal: 6, more: 2 },
];

export const MULTIPLIERS = [1, 2, 3, 5];

export type LampShape = 'circle' | 'arrow' | 'chevron' | 'pill' | 'rect';

export interface Lamp {
  x: number;
  y: number;
  shape: LampShape;
  w: number;
  h: number;
  color: string;
  label?: string;
  /** Direction for arrows, in radians (0 points up). */
  angle?: number;
}

const lamp = (spec: Lamp) => spec;

/** Every insert on the table, by what it shows. */
export const LAMPS = {
  lanes: [150, 200, 250].map((x) =>
    lamp({ x, y: 118, shape: 'circle', w: 12, h: 12, color: '#7cf3ff' }),
  ),
  targets: TARGETS.map((target) =>
    lamp({ x: 74, y: (target.ay + target.by) / 2, shape: 'rect', w: 7, h: 13, color: '#ffd23f' }),
  ),
  orbit: lamp({ x: 32, y: 474, shape: 'arrow', w: 18, h: 26, color: '#4dff9a', angle: 0 }),
  dock: lamp({ x: 338, y: 432, shape: 'arrow', w: 18, h: 24, color: '#ff9f43', angle: 0 }),
  extraBall: lamp({
    x: 338,
    y: 466,
    shape: 'pill',
    w: 34,
    h: 16,
    color: '#ff3b3b',
    label: 'EXTRA',
  }),
  missions: MISSIONS.map((mission, i) =>
    lamp({
      x: 140 + i * 30,
      y: 292,
      shape: 'circle',
      w: 16,
      h: 16,
      color: '#c77dff',
      label: mission.short,
    }),
  ),
  ranks: RANKS.map((_, i) =>
    lamp({
      x: CENTER,
      y: 470 - i * 27,
      shape: 'chevron',
      w: 46,
      h: 20,
      color: i < 3 ? '#4fc3ff' : '#ffd166',
      label: RANK_SHORT[i],
    }),
  ),
  multipliers: MULTIPLIERS.slice(1).map((value, i) =>
    lamp({
      x: 160 + i * 40,
      y: 526,
      shape: 'circle',
      w: 24,
      h: 24,
      color: '#ff5fa2',
      label: `${value}X`,
    }),
  ),
  shootAgain: lamp({
    x: CENTER,
    y: 634,
    shape: 'pill',
    w: 58,
    h: 16,
    color: '#ff3b3b',
    label: 'AGAIN',
  }),
};
