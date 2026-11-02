import { BufferAttribute, type BufferGeometry, Color, type Mesh, MeshBasicMaterial } from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { markLive } from '@/intro/shared/render/materials';

/** Softness of the fill's leading edge, as a share of the strip's length. */
const EDGE = 0.08;
/** Colour of the diffuser while it is dark: smoked plastic, a shade off black. */
const DARK = 0.012;

const lit = new Color();

/**
 * An addressable LED strip: lights up from one end, each point in its own
 * colour, drawn from vertex colours so it costs one draw and one small upload.
 */
export class GradientStrip {
  readonly mesh: Mesh;
  /** Each vertex's place along the strip, 0 to 1. */
  private readonly along: Float32Array;
  private readonly colours: BufferAttribute;
  /** The strip was last painted with nothing filled, all dark. */
  private dark = true;

  /** Takes over `geometry`; `alongAt` says how far along the strip a vertex is, 0 to 1. */
  constructor(geometry: BufferGeometry, alongAt: (x: number, y: number, z: number) => number) {
    const position = geometry.getAttribute('position');
    this.along = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      this.along[i] = alongAt(position.getX(i), position.getY(i), position.getZ(i));
    }
    this.colours = new BufferAttribute(new Float32Array(position.count * 3).fill(DARK), 3);
    geometry.setAttribute('color', this.colours);
    this.mesh = makeMesh(geometry, markLive(new MeshBasicMaterial({ vertexColors: true })), {
      castShadow: false,
      receiveShadow: false,
    });
  }

  /**
   * Lights the strip up to `fill` (0 to 1), each point in the colour
   * `colourAt` gives for its place along the strip, times `level`.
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
