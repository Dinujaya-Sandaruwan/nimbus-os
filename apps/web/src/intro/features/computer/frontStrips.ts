import { BoxGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { GradientStrip } from './gradientStrip';
import { D, H, W } from './towerSpec';

/** Inset from the case's side to the strip's centre: the middle of the bezel's side rail. */
const INSET = 0.00525;
const WIDTH = 0.003;
const BOTTOM = 0.014;
const TOP = H - 0.014;
/** Rows of vertices up each strip: enough for a smooth wave and fill edge. */
const ROWS = 40;

/** The two strips up the front of the case, on the bezel's side rails, filling from the bottom. */
export class FrontStrips extends GradientStrip {
  constructor() {
    const length = TOP - BOTTOM;
    const parts: BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const strip = new BoxGeometry(WIDTH, length, 0.0012, 1, ROWS, 1).toNonIndexed();
      strip.translate(side * (W / 2 - INSET), BOTTOM + length / 2, D / 2 + 0.0004);
      parts.push(strip);
    }
    const geometry = mergeGeometries(parts);
    parts.forEach((part) => part.dispose());
    super(geometry, (_x, y) => (y - BOTTOM) / length);
  }
}
