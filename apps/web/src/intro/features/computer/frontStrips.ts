import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Color,
  type Mesh,
  MeshBasicMaterial,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { makeMesh } from '@/intro/shared/render/meshes';

import { D, H, W } from './towerSpec';
import { markLive } from '@/intro/shared/render/materials';

/** Inset from the case's side to the strip's centre: the middle of the bezel's side rail. */
const INSET = 0.00525;
const WIDTH = 0.003;
const BOTTOM = 0.014;
const TOP = H - 0.014;
/** Rows of vertices up each strip: enough for a smooth wave and fill edge. */
const ROWS = 40;
/** Softness of the fill's leading edge, as a share of the strip's length. */
const EDGE = 0.08;
/** Colour of the diffuser while it is dark: smoked plastic, a shade off black. */
const DARK = 0.012;

const lit = new Color();

/**
 * Two RGB light strips down the front of the tower, set into the bezel's side
 * rails, full height either side of the mesh and the button band, as on most RGB cases. Each vertex takes its
 * own colour, so a rainbow can run up them and they can fill from the bottom
 * as the machine starts. Unlit, like the button's ring: index.ts keeps their
 * brightness under the bloom threshold.
 */
export class FrontStrips {
  readonly mesh: Mesh;
  /** Each vertex's height up the case, 0 at the bottom of the strips to 1 at the top. */
  private readonly along: Float32Array;
  private readonly colours: BufferAttribute;
  /** The strips were last painted with nothing filled, all dark. */
  private dark = true;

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
    const position = geometry.getAttribute('position');
    this.along = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      this.along[i] = (position.getY(i) - BOTTOM) / length;
    }
    this.colours = new BufferAttribute(new Float32Array(position.count * 3).fill(DARK), 3);
    geometry.setAttribute('color', this.colours);
    this.mesh = makeMesh(geometry, markLive(new MeshBasicMaterial({ vertexColors: true })), {
      castShadow: false,
      receiveShadow: false,
    });
  }

  /**
   * Lights the strips up to `fill` (0 to 1, from the bottom), each point in
   * the colour `colourAt` gives for its height, times `level`.
   */
  paint(fill: number, level: number, colourAt: (along: number, out: Color) => Color): void {
    // Nothing filled is all dark whatever the colours, so skip the upload.
    if (fill <= 0 && this.dark) return;
    this.dark = fill <= 0;
    const array = this.colours.array as Float32Array;
    this.along.forEach((along, i) => {
      const on = Math.min(Math.max((fill * (1 + EDGE) - along) / EDGE, 0), 1) * level;
      colourAt(along, lit).multiplyScalar(on);
      array[i * 3] = DARK + lit.r;
      array[i * 3 + 1] = DARK + lit.g;
      array[i * 3 + 2] = DARK + lit.b;
    });
    this.colours.needsUpdate = true;
  }
}
