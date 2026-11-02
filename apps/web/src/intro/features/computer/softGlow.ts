import { AdditiveBlending, Float32BufferAttribute, MeshBasicMaterial, RingGeometry } from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { markLive } from '@/intro/shared/render/materials';

const SPOKES = 48;
const RINGS = 16;

/** Brightest in the middle, fading to nothing at the rim. */
const poolFalloff = (out: number): number => Math.max(0, 1 - out * out) ** 2;

/**
 * A soft patch of light, its brightness at each distance from the middle (0)
 * to the rim (1) given by `falloff`. It is added to whatever is drawn behind
 * it and hidden by anything in front. It is drawn, not lit: a real light
 * coming on changes the shader every material in the room is drawn with, and
 * on a first visit the GPU takes seconds to build those shaders. It starts
 * black rather than hidden, so its program is in use from the first frame and
 * the press costs nothing to draw.
 */
export function softGlow(
  radiusX: number,
  radiusY: number,
  {
    falloff = poolFalloff,
    rings = RINGS,
  }: { falloff?: (out: number) => number; rings?: number } = {},
) {
  const geometry = new RingGeometry(0, 1, SPOKES, rings);
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const out = Math.hypot(position.getX(i), position.getY(i));
    colours.fill(falloff(out), i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.scale(radiusX, radiusY, 1);
  const material = markLive(
    new MeshBasicMaterial({
      color: '#000000',
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const mesh = makeMesh(geometry, material, { castShadow: false, receiveShadow: false });
  // First of the see-through things, so glass in front draws over it.
  mesh.renderOrder = -1;
  return { mesh, material };
}
