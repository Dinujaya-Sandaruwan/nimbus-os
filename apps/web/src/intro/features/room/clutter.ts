import type { Object3D } from 'three';

import { buildBackpack } from './backpack';
import { buildBin } from './bin';
import { buildPower } from './power';
import { buildMovingBoxes } from './cardboard';

/** The clutter on the floor, piece by piece, so the loader can paint between them. */
export function clutterParts(): (() => Object3D)[] {
  return [buildMovingBoxes, buildBin, buildPower, buildBackpack];
}
