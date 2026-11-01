import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from 'three';

import { roundOnto } from './chairParts';

/** A padded part's box before it is rounded and bent: half size, edge radius, bend. */
export interface PaddedShape {
  half: Vector3;
  radius: number;
  deform: (p: Vector3) => void;
}

/**
 * Points round a rounded rectangle of half size `hx` by `hy` with corners of
 * radius `corner`. Open outlines leave out the bottom edge, starting low on
 * the left (y = `bottom`) and finishing low on the right.
 */
function outline(hx: number, hy: number, corner: number, open: boolean, bottom = -hy) {
  const points: [number, number][] = [];
  const arc = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= 8; i++) {
      const a = from - (i / 8) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * corner, cy + Math.sin(a) * corner]);
    }
  };
  if (open) points.push([-hx, bottom]);
  arc(-hx + corner, hy - corner, Math.PI);
  arc(hx - corner, hy - corner, Math.PI / 2);
  if (open) {
    points.push([hx, bottom]);
  } else {
    arc(hx - corner, -hy + corner, 0);
    arc(-hx + corner, -hy + corner, -Math.PI / 2);
  }
  return points;
}

/** Fills in straight runs, so a curve through the points hugs a bent surface. */
function densify(points: [number, number][], step: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i] ?? [0, 0];
    const [bx, by] = points[i + 1] ?? [0, 0];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 0; k < n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  const last = points[points.length - 1];
  if (last) out.push(last);
  return out;
}

/** A closed outline filled in all the way round, without repeating its first point. */
function loop(points: [number, number][], step: number) {
  const first = points[0];
  return first ? densify([...points, first], step).slice(0, -1) : [];
}
/**
 * Piping: a rolled cord along the edge where a padded part's front (`face`
 * 1) or rear (-1) face turns into its sides, over the top and, when
 * `closed`, under the bottom too. It runs on the rounded edge's diagonal,
 * where a sewn welt sits, and follows the part's bend.
 */
export function piping(
  shape: PaddedShape,
  face: 1 | -1,
  cordRadius: number,
  { closed = false, bottom }: { closed?: boolean; bottom?: number } = {},
): TubeGeometry {
  const { half, radius, deform } = shape;
  const corner = Math.max(radius * 1.6, 0.02);
  const corners = outline(half.x, half.y, corner, !closed, bottom ?? -half.y);
  const flat = closed ? loop(corners, 0.02) : densify(corners, 0.02);
  const points = flat.map(([x, y]) => {
    const p = roundOnto(new Vector3(x, y, face * half.z), half, radius, cordRadius * 0.35);
    deform(p);
    return p;
  });
  const curve = new CatmullRomCurve3(points, closed, 'centripetal');
  return new TubeGeometry(curve, points.length * 3, cordRadius, 8, closed);
}

/**
 * A flat strap `width` wide wrapped round a padded part at height `y`,
 * standing `lift` off its surface. Returns the band and where it crosses
 * the middle of the rear face, for a buckle.
 */
export function strap(
  shape: PaddedShape,
  y: number,
  width: number,
  lift: number,
): { geometry: BufferGeometry; rear: Vector3 } {
  const { half, radius, deform } = shape;
  const ring = loop(outline(half.x, half.z, radius, false), 0.01);
  const positions: number[] = [];
  const index: number[] = [];
  const at = ([x, z]: [number, number], dy: number) => {
    const p = roundOnto(new Vector3(x, y + dy, -z), half, radius, lift);
    deform(p);
    return p;
  };
  ring.forEach((point, i) => {
    for (const dy of [-width / 2, width / 2]) {
      const p = at(point, dy);
      positions.push(p.x, p.y, p.z);
    }
    // Join each pair to the next, and the last back round to the first.
    const a = i * 2;
    const b = ((i + 1) % ring.length) * 2;
    index.push(a, b, a + 1, a + 1, b, b + 1);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, rear: at([0, half.z], 0) };
}
