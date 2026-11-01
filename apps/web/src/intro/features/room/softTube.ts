import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from 'three';

export interface SoftTubeOptions {
  /** Half-width of the tube across its flat side, from 0 (start) to 1 (end) along it. */
  radius: (u: number) => number;
  /** Depth over width: 1 is round, 0.4 is a sleeve lying flat. */
  flatten?: number;
  /** The direction the tube is squashed along (it lies against a surface facing this way). */
  normal?: Vector3;
  /** Extra outward bulge at a point, for bunched folds and ribs: (u, angle) -> fraction of radius. */
  ripple?: (u: number, angle: number, length: number) => number;
  /** Close the ends by pinching the first or last ring to a point. */
  closeStart?: boolean;
  closeEnd?: boolean;
  segments?: number;
  radialSegments?: number;
}

/**
 * A soft fabric tube swept along a curve: a sleeve, a sock, a cord. Unlike
 * TubeGeometry it can taper, lie squashed flat against a surface and bunch
 * into folds. UVs run u along the tube (in metres) and v round it.
 */
export function softTube(points: Vector3[], options: SoftTubeOptions): BufferGeometry {
  const {
    radius,
    flatten = 1,
    normal = new Vector3(0, 0, 1),
    ripple,
    closeEnd = false,
    closeStart = false,
    segments = 64,
    radialSegments = 20,
  } = options;
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  const length = curve.getLength();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const centre = new Vector3();
  const tangent = new Vector3();
  const side = new Vector3();
  const depth = new Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, centre);
    curve.getTangentAt(u, tangent);
    side.crossVectors(tangent, normal);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    side.normalize();
    depth.crossVectors(side, tangent).normalize();
    const pinch = (closeEnd && i === segments) || (closeStart && i === 0) ? 0 : 1;
    for (let j = 0; j <= radialSegments; j++) {
      const angle = (j / radialSegments) * Math.PI * 2;
      const r = radius(u) * (1 + (ripple?.(u, angle, length) ?? 0)) * pinch;
      positions.push(
        centre.x + (side.x * Math.cos(angle) + depth.x * Math.sin(angle) * flatten) * r,
        centre.y + (side.y * Math.cos(angle) + depth.y * Math.sin(angle) * flatten) * r,
        centre.z + (side.z * Math.cos(angle) + depth.z * Math.sin(angle) * flatten) * r,
      );
      uvs.push(u * length, j / radialSegments);
    }
  }
  const ring = radialSegments + 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * ring + j;
      const b = a + ring;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
