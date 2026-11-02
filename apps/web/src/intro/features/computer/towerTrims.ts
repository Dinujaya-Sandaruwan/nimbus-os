import { BoxGeometry, type Mesh, MeshBasicMaterial } from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { markLive } from '@/intro/shared/render/materials';

import { BOARD, BOARD_X, D, H, SHEET, SHROUD_FRONT, SHROUD_TOP, W } from './towerSpec';

/** One strip of LEDs on the case, lit in the colour for `height` up it, 0 to 1. */
export interface Trim {
  mesh: Mesh;
  material: MeshBasicMaterial;
  height: number;
}

/** Thickness of a strip, in metres: thin, but enough to read from across the room. */
const STRIP = 0.0035;
/** Where the strips inside the case run along the glass, clear of the frame. */
const GLASS_SIDE = -W / 2 + SHEET + 0.008;

function trim(size: [number, number, number], at: [number, number, number]): Trim {
  const material = markLive(new MeshBasicMaterial({ color: '#030304' }));
  const mesh = makeMesh(new BoxGeometry(...size), material, {
    castShadow: false,
    receiveShadow: false,
  });
  mesh.position.set(...at);
  return { mesh, material, height: Math.min(at[1] / H, 1) };
}

/**
 * The rest of the build's lighting, inside and seen through the glass: along the
 * top of the power supply shroud, under the roof and up the edge of the board.
 */
export function buildTrims(): Trim[] {
  const shroudFrom = -D / 2 + 0.03;
  const roofFrom = -D / 2 + 0.03;
  const roofTo = D / 2 - 0.05;
  const boardHeight = BOARD.top - BOARD.bottom;
  return [
    trim(
      [STRIP, STRIP, SHROUD_FRONT - shroudFrom],
      [GLASS_SIDE, SHROUD_TOP + STRIP / 2 + 0.0005, (shroudFrom + SHROUD_FRONT) / 2],
    ),
    trim(
      [STRIP, STRIP, roofTo - roofFrom],
      [GLASS_SIDE, H - SHEET - STRIP / 2 - 0.002, (roofFrom + roofTo) / 2],
    ),
    trim(
      [0.0012, boardHeight, STRIP],
      [BOARD_X - 0.0012, BOARD.bottom + boardHeight / 2, BOARD.front + 0.006],
    ),
  ];
}
