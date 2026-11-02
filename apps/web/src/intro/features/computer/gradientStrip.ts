import {
  AdditiveBlending,
  BufferAttribute,
  type BufferGeometry,
  Color,
  type Mesh,
  MeshBasicMaterial,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { markLive } from '@/intro/shared/render/materials';

/** Softness of the fill's leading edge, as a share of the strip's length. */
const EDGE = 0.08;
/** Colour of the diffuser while it is dark: smoked plastic, a shade off black. */
const DARK = 0.012;

const lit = new Color();

type At<T> = (x: number, y: number, z: number) => T;

/**
 * An addressable LED strip: lights up from one end, each point in its own
 * colour, drawn from vertex colours so it costs one draw and one small upload.
 */
export class GradientStrip {
  readonly mesh: Mesh;
  /** Each vertex's place along the strip, 0 to 1. */
  private readonly along: Float32Array;
  private readonly colours: BufferAttribute;
  /** What each vertex shows while dark. */
  private readonly base: number;
  /** How much of the strip's light each vertex shows, for an end fading out or a glow fading away. */
  private readonly share: Float32Array | null = null;
  /** The strip was last painted with nothing filled, all dark. */
  private dark = true;

  /**
   * Takes over `geometry`; `alongAt` says how far along the strip a vertex is,
   * 0 to 1, and `shareAt` how much of the colour it shows. With `glow` it is the
   * light round a strip rather than the strip: added to what's behind it and
   * truly black until lit.
   */
  constructor(
    geometry: BufferGeometry,
    alongAt: At<number>,
    shareAt?: At<number>,
    glow = false,
  ) {
    const position = geometry.getAttribute('position');
    this.along = new Float32Array(position.count);
    if (shareAt) this.share = new Float32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      this.along[i] = alongAt(x, y, z);
      if (this.share && shareAt) this.share[i] = shareAt(x, y, z);
    }
    this.base = glow ? 0 : DARK;
    this.colours = new BufferAttribute(new Float32Array(position.count * 3).fill(this.base), 3);
    geometry.setAttribute('color', this.colours);
    const material = new MeshBasicMaterial({ vertexColors: true });
    if (glow) {
      material.transparent = true;
      material.blending = AdditiveBlending;
      material.depthWrite = false;
      material.fog = false;
    }
    this.mesh = makeMesh(geometry, markLive(material), { castShadow: false, receiveShadow: false });
    // After the front's mesh: drawn before it, the glow would stop dead in a line where the mesh begins.
    if (glow) this.mesh.renderOrder = 1;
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
      const share = this.share?.[i] ?? 1;
      const on = Math.min(Math.max((fill * (1 + EDGE) - along) / EDGE, 0), 1) * level * share;
      colourAt(along, lit).multiplyScalar(on);
      array[i * 3] = this.base + lit.r;
      array[i * 3 + 1] = this.base + lit.g;
      array[i * 3 + 2] = this.base + lit.b;
    });
    this.colours.needsUpdate = true;
  }
}
