import { SphereGeometry, Vector3 } from 'three';

/** Signed distance to a surface, negative inside, in metres. */
export type Sdf = (x: number, y: number, z: number) => number;

/** Polynomial smooth minimum: a union of two shapes with a fillet of size `k`. */
export function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Smooth maximum: an intersection, or a cut when `b` is negated, with a soft edge. */
export function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}

/**
 * Distance to an ellipsoid of half-sizes `r` centred on the origin, a close
 * bound that is exact on the surface (after Inigo Quilez).
 */
export function ellipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

/**
 * Turns a point by `angle` round the x axis, so a shape can be pitched by
 * evaluating it in the turned coordinates.
 */
export function pitch(y: number, z: number, angle: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [y * c - z * s, y * s + z * c];
}

/**
 * Meshes a closed surface that every ray from `centre` crosses: a sphere's
 * vertices are pushed out along their rays onto the outermost crossing,
 * found by sphere tracing in from `reach` and refined by bisection. Normals
 * come from the field itself, so blended joins shade without a seam.
 */
export function sdfGeometry(
  sdf: Sdf,
  centre: Vector3,
  { reach = 0.1, widthSegments = 160, heightSegments = 120 } = {},
) {
  const geometry = new SphereGeometry(1, widthSegments, heightSegments);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const at = (t: number, d: Vector3) =>
    sdf(centre.x + d.x * t, centre.y + d.y * t, centre.z + d.z * t);
  const dir = new Vector3();
  const eps = 0.00015;
  for (let i = 0; i < position.count; i++) {
    dir.fromBufferAttribute(position, i).normalize();
    let t = reach;
    for (let step = 0; step < 200 && t > 0; step++) {
      const d = at(t, dir);
      if (d < 0.00002) break;
      t -= Math.max(d * 0.8, 0.00005);
    }
    // Bisect between just outside and the inside point the trace stopped at.
    // The field is only a bound away from the surface, so widen the bracket
    // until it really straddles the crossing.
    let outer = Math.min(reach, t + 0.0004);
    while (outer < reach && at(outer, dir) <= 0) outer = Math.min(reach, outer + 0.0004);
    let inner = Math.max(0, t - 0.0004);
    while (inner > 0 && at(inner, dir) > 0) inner = Math.max(0, inner - 0.0004);
    for (let k = 0; k < 18; k++) {
      const mid = (outer + inner) / 2;
      if (at(mid, dir) > 0) outer = mid;
      else inner = mid;
    }
    const r = (outer + inner) / 2;
    const x = centre.x + dir.x * r;
    const y = centre.y + dir.y * r;
    const z = centre.z + dir.z * r;
    position.setXYZ(i, x, y, z);
    const n = new Vector3(
      sdf(x + eps, y, z) - sdf(x - eps, y, z),
      sdf(x, y + eps, z) - sdf(x, y - eps, z),
      sdf(x, y, z + eps) - sdf(x, y, z - eps),
    ).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}
