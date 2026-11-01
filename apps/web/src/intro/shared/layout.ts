/**
 * Where things sit in the room, in metres. The camera looks at the back wall
 * (z = ROOM.backZ) from the open side of the room; x runs left to right.
 * Features read these so the computer lands on the desk and the notice board
 * lands beside it without importing each other.
 */

export const ROOM = {
  minX: -2.6,
  maxX: 2.9,
  ceilingY: 2.75,
  backZ: -2.2,
  frontZ: 2.6,
} as const;

/** Cork board on the back wall, holding the notice. */
export const CORKBOARD = {
  x: -0.38,
  y: 1.46,
  width: 1.12,
  height: 0.86,
} as const;

/** Framed print on the wall between the board and the monitor. */
export const POSTER = {
  x: 0.47,
  y: 1.7,
  width: 0.34,
  height: 0.46,
} as const;

export const DESK = {
  minX: 0.35,
  maxX: 2.45,
  depth: 0.78,
  topY: 0.75,
  thickness: 0.035,
  /** Front edge of the desk top. */
  get frontZ(): number {
    return ROOM.backZ + this.depth;
  },
} as const;

/** 27" 16:9 panel. `y` is the centre of the visible screen. */
export const MONITOR = {
  x: 1.18,
  y: 1.1,
  z: -1.96,
  screenWidth: 0.597,
  screenHeight: 0.336,
} as const;

/** Mid-tower case standing on the desk, front facing the room. */
export const TOWER = {
  x: 2.13,
  z: -1.86,
  width: 0.235,
  height: 0.49,
  depth: 0.46,
} as const;

export const SHELF = {
  minX: 1.58,
  maxX: 2.48,
  y: 1.74,
  depth: 0.22,
} as const;

/** Window in the left wall (x = ROOM.minX); z/y is the centre of the opening. */
export const WINDOW = {
  z: 0.35,
  y: 1.55,
  width: 1.3,
  height: 1.25,
  /** Thickness of the wall around the opening. */
  depth: 0.2,
} as const;

/** Swing-arm wall light right of the shelf; x/y/z is the centre of its shade. */
export const SCONCE = {
  wallX: 2.79,
  x: 2.63,
  y: 1.52,
  z: -2.1,
} as const;

/** Bed with its headboard against the front wall, along the right wall. */
export const BED = {
  minX: 1.66,
  maxX: 2.86,
  /** Foot end, towards the desk. */
  footZ: 0.5,
  /** Head end, just off the front wall. */
  headZ: 2.5,
  mattressTopY: 0.56,
} as const;

/** Bedside table left of the bed; x/z is its centre. */
export const NIGHTSTAND = { x: 1.3, z: 2.36, width: 0.46, depth: 0.4, height: 0.52 } as const;

/** Door in the front wall (z = ROOM.frontZ); x is its centre. */
export const DOOR = { x: -0.55, width: 0.86, height: 2.05 } as const;

/** Width of the door's casing. */
export const DOOR_CASING = 0.07;

/**
 * Light switch centre on the front wall: on the door's latch side (the
 * handle is on the -x side), a hand's width past the casing.
 */
export const LIGHT_SWITCH = { x: DOOR.x - DOOR.width / 2 - DOOR_CASING - 0.14, y: 1.2 } as const;

/** Wardrobe in the front-left corner, its back to the front wall. */
export const WARDROBE = { minX: -2.55, maxX: -1.45, depth: 0.58, height: 2 } as const;

/** Wall clock above the monitor. */
export const CLOCK = {
  x: 1.18,
  y: 1.98,
  radius: 0.15,
} as const;

/**
 * Points the resting camera must keep in view, whatever the screen shape:
 * the whole notice board with its fairy lights, and the PC from its power
 * button down to the desk. The camera fits these, not the whole wall.
 */
export const HERO_POINTS: readonly (readonly [number, number, number])[] = [
  [CORKBOARD.x - CORKBOARD.width / 2 - 0.05, CORKBOARD.y + CORKBOARD.height / 2 + 0.1, ROOM.backZ],
  [CORKBOARD.x - CORKBOARD.width / 2 - 0.05, CORKBOARD.y - CORKBOARD.height / 2 - 0.05, ROOM.backZ],
  [TOWER.x + TOWER.width / 2 + 0.04, DESK.topY + TOWER.height + 0.06, TOWER.z + TOWER.depth / 2],
  [TOWER.x + TOWER.width / 2 + 0.04, DESK.topY - 0.05, TOWER.z + TOWER.depth / 2],
  [TOWER.x + TOWER.width / 2, DESK.topY, TOWER.z - TOWER.depth / 2],
  [CLOCK.x, CLOCK.y + CLOCK.radius + 0.05, ROOM.backZ],
  [MONITOR.x, DESK.topY - 0.06, DESK.frontZ],
];
