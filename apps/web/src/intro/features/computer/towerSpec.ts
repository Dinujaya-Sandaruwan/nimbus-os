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
