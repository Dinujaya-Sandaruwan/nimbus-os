import { BufferGeometry, Float32BufferAttribute } from 'three';

/** One key unit, the width of a letter key. */
export const U = 0.019;
export const CAP_HEIGHT = 0.0095;

/** Gap between neighbouring caps at their foot. */
const GAP = 0.0022;
/** How far each side leans in from foot to top; the back leans a little more. */
const LEAN = 0.0019;
const BACK_LEAN = 1.3;
/** Corner radius in plan at the foot and the top, and the fillet round the top edge. */
const FOOT_RADIUS = 0.0011;
const TOP_RADIUS = 0.0019;
const FILLET = 0.0008;
/** Depth of the cylindrical dish at the middle of the top. */
const DISH = 0.0009;

/** Size of a cap's foot. */
export function footSize(units: number) {
  return { width: units * U - GAP, depth: U - GAP };
}

/** Half-size of the flat-topped part of the top, inside the fillet. */
function topHalf(units: number) {
  const foot = footSize(units);
  return {
    x: foot.width / 2 - LEAN - FILLET,
    z: foot.depth / 2 - LEAN * ((1 + BACK_LEAN) / 2) - FILLET,
  };
}

/** Half-width of the top of a 1u cap: the dish curves over this far from each end. */
const CURVE = topHalf(1).x;

/**
 * How far the top dips at `x` across the cap: a cylinder running front to
 * back, as on OEM and Cherry profiles. Wide keys keep the same curve at the
 * ends with a level trough between, so a space bar is not a deep gutter.
 */
export function dish(units: number, x: number): number {
  const flat = topHalf(units).x - CURVE;
  const s = Math.min(1, Math.max(0, Math.abs(x) - flat) / (CURVE + FILLET));
  return DISH * (1 - s * s);
}

/** Height of the top surface at `x`, in the cap's own frame (centred on y = 0). */
export function topAt(units: number, x: number): number {
  return CAP_HEIGHT / 2 - dish(units, x);
}

/** Size of the printable area of the top, inside the fillet and a small margin. */
export function legendSize(units: number) {
  const half = topHalf(units);
  return { width: half.x * 2 - 0.0012, depth: half.z * 2 - 0.0012 };
}

interface Ring {
  hw: number;
  hd: number;
  r: number;
  /** Centre offset along z (the back leans more, so the top sits forward). */
  z: number;
  y: number;
}

/**
 * Points round a rounded rectangle, always the same count for a key width so
 * neighbouring rings stitch into quads. Clockwise seen from above, starting
 * on the right side.
 */
function ringPoints(ring: Ring, nx: number, nz: number, nc: number): [number, number][] {
  const r = Math.max(0, Math.min(ring.r, ring.hw, ring.hd));
  const sx = Math.max(0, ring.hw - r);
  const sz = Math.max(0, ring.hd - r);
  const points: [number, number][] = [];
  const edge = (x0: number, z0: number, x1: number, z1: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const t = i / n;
      points.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
    }
  };
  const corner = (cx: number, cz: number, start: number) => {
    for (let i = 0; i < nc; i++) {
      const a = start + (i / nc) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
  };
  edge(sx + r, -sz, sx + r, sz, nz);
  corner(sx, sz, 0);
  edge(sx, sz + r, -sx, sz + r, nx);
  corner(-sx, sz, Math.PI / 2);
  edge(-sx - r, sz, -sx - r, -sz, nz);
  corner(-sx, -sz, Math.PI);
  edge(-sx, -sz - r, sx, -sz - r, nx);
  corner(sx, -sz, Math.PI * 1.5);
  return points.map(([x, z]) => [x, z + ring.z]);
}

/**
 * A sculpted keycap: leaning sides with rounded corners, a rounded top edge
 * and a cylindrical dish in the top, lofted ring by ring from the foot up and
 * then in across the top. Centred on y = 0 like a box of CAP_HEIGHT; open
 * underneath, where the stem would be.
 */
export function keycap(units: number): BufferGeometry {
  const foot = footSize(units);
  const top = topHalf(units);
  const frontLean = LEAN;
  const backLean = LEAN * BACK_LEAN;
  const shift = (backLean - frontLean) / 2;
  const wallTop = CAP_HEIGHT / 2 - FILLET;
  const rings: (Ring & { weight: number })[] = [];
  // The walls, from the foot up to where the fillet starts.
  for (let i = 0; i <= 4; i++) {
    const t = i / 4;
    rings.push({
      hw: foot.width / 2 - LEAN * t,
      hd: foot.depth / 2 - ((frontLean + backLean) / 2) * t,
      r: FOOT_RADIUS + (TOP_RADIUS - FOOT_RADIUS) * t,
      z: shift * t,
      y: -CAP_HEIGHT / 2 + (wallTop + CAP_HEIGHT / 2) * t,
      weight: t * t,
    });
  }
  // The fillet rolling over onto the top.
  for (let i = 1; i <= 3; i++) {
    const a = (i / 3) * (Math.PI / 2);
    const inset = FILLET * (1 - Math.cos(a));
    rings.push({
      hw: top.x + FILLET - inset,
      hd: top.z + FILLET - inset,
      r: TOP_RADIUS - inset,
      z: shift,
      y: wallTop + FILLET * Math.sin(a),
      weight: 1,
    });
  }
  // The top, in rings closing in on its middle.
  for (let i = 1; i <= 4; i++) {
    const inset = top.z * (i / 4);
    rings.push({
      hw: top.x - inset,
      hd: top.z - inset,
      r: TOP_RADIUS - FILLET - inset,
      z: shift,
      y: CAP_HEIGHT / 2,
      weight: 1,
    });
  }

  const nx = Math.max(6, Math.round(units * 8));
  const nz = 4;
  const nc = 3;
  const positions: number[] = [];
  let count = 0;
  for (const ring of rings) {
    const points = ringPoints(ring, nx, nz, nc);
    count = points.length;
    for (const [x, z] of points) {
      positions.push(x, ring.y - dish(units, x) * ring.weight, z);
    }
  }
  const index: number[] = [];
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < count; i++) {
      const a = k * count + i;
      const b = k * count + ((i + 1) % count);
      const c = b + count;
      const d = a + count;
      index.push(a, d, c, a, c, b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
