import { TOWER } from '@/intro/shared/layout';

/**
 * Where the parts of the PC sit inside the case, in metres. The origin is the
 * centre of the case's footprint at the underside of the chassis; +z is the
 * mesh front, -x the glass side and +x the solid side behind the board.
 */
export const W = TOWER.width;
export const H = TOWER.height;
export const D = TOWER.depth;

/** Steel sheet thickness of the outer panels. */
export const SHEET = 0.004;
/** Depth of the front bezel (frame plus mesh). */
export const BEZEL = 0.018;
/**
 * Solid band across the top of the front bezel, above the mesh, holding the
 * power button where it faces the room: its height and the button centre.
 */
export const FRONT_BAND = { height: 0.044, buttonY: H - 0.022 } as const;
/** Inside face of the motherboard tray. */
export const TRAY_X = W / 2 - 0.024;
/** Front face of the motherboard PCB (it faces the glass, -x). */
export const BOARD_X = TRAY_X - 0.007;

/** ATX board, 244 x 305 mm, rear I/O at the back (-z). */
export const BOARD = {
  back: -0.212,
  front: -0.212 + 0.244,
  top: 0.452,
  bottom: 0.452 - 0.305,
} as const;

/** CPU socket centre, under the pump. */
export const SOCKET = { y: 0.364, z: -0.092 } as const;

/** Top of the power supply shroud. */
export const SHROUD_TOP = 0.13;
/** Front end of the power supply shroud. */
export const SHROUD_FRONT = D / 2 - BEZEL - 0.09;
/**
 * The light on the motherboard, sized to stay inside the case: it is added to
 * whatever is behind it, so past the roof it would hang in the air.
 */
const BOARD_GLOW_Y = 0.3;
const BOARD_GLOW_Z = -0.08;
export const BOARD_GLOW = {
  y: BOARD_GLOW_Y,
  z: BOARD_GLOW_Z,
  radiusY: H - SHEET - BOARD_GLOW_Y,
  radiusZ: D / 2 - SHEET + BOARD_GLOW_Z,
};

/** Graphics card: PCB plane height, its length along z and how far it stands off the board. */
export const GPU = {
  pcbY: 0.262,
  back: -0.214,
  front: -0.214 + 0.31,
  /** Edge facing the glass. */
  edgeX: -0.05,
  /** Underside of the cooler. */
  bottomY: 0.204,
} as const;

/** Front intake fans, centred on this x and stacked from this height. */
export const FRONT_FAN = { x: -0.012, z: D / 2 - BEZEL - 0.016, firstY: 0.1 } as const;

/** Four DIMMs in front of the socket: first slot's depth, pitch, and the sticks' span. */
export const RAM = { firstZ: -0.036, pitch: 0.0085, bottom: 0.2995, top: 0.4305 } as const;

/** 240 mm radiator under the roof, its fans hanging below it. */
export const RADIATOR = {
  x: -0.012,
  top: H - SHEET,
  thickness: 0.027,
  back: -0.198,
  front: 0.088,
} as const;
export const ROOF_FAN = { y: H - SHEET - 0.027 - 0.013, z: [-0.128, -0.003] } as const;

/** The board's power sockets: 24-pin at the front edge, 8-pin CPU power top left. */
export const ATX24 = { y: 0.345, z: BOARD.front - 0.008 } as const;
export const EPS = { y: BOARD.top - 0.0075, z: -0.165 } as const;
/**
 * The graphics card's two 8-pin sockets, near its front end as on real cards.
 * Each cable leaves its plug toward the glass, bends straight down off the
 * card's top edge and drops past the card's side, side by side, into the
 * shroud: `dropX` is the drop's centre and `cutout` the slot in the shroud
 * they disappear into.
 */
export const GPU_POWER = {
  z: [0.052, 0.076],
  dropX: -0.0735,
  cutout: { x: -0.0735, z: 0.064, width: 0.022, depth: 0.05 },
} as const;
