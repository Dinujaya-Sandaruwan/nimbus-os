import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';

import { createRng } from '@/intro/shared/textures/noise';

export interface DrapeOptions {
  /**
   * Flat top the cloth lies on, across (x) and along (z), measured between
   * the centres of the rounded edges it rolls over.
   */
  width: number;
  length: number;
  /** Radius of the rounded edge it rolls over (a mattress corner, a duvet). */
  edge?: number;
  /** How far the cloth hangs past the -x and +x sides, the foot (-z) and head (+z). */
  sideDrop: number | [number, number];
  footDrop: number;
  headDrop?: number;
  /** Thickness of the cloth: a few millimetres for a throw, centimetres for a duvet. */
  thickness: number;
  /** Rise of the top in the middle, for a filled duvet; 0 for a thin throw. */
  puff: number;
  /** Height of the loose, rolling folds over the top. */
  wrinkle: number;
  /** Number of sharper creases pressed into the top. */
  creases?: number;
  /** How far the hanging cloth billows out in folds. */
  hang?: number;
  /** How far hanging cloth swings out per metre it falls. */
  flare?: number;
  /**
   * How far the roll over the edge reaches out before the cloth falls, as a
   * multiple of how far it drops: 1 is round, more is a fuller, softer overhang.
   */
  reach?: number;
  /** Depth of the folds that radiate from each hanging corner. */
  cornerFolds?: number;
  /** Stitched channels: cell size and how far the stitching pinches the filling (0-1). */
  quilt?: { cell: number; depth: number };
  /** Head end turned back over itself; `skew` slants the fold line across the bed. */
  turnBack?: { length: number; skew: number };
  /** Billow of the cloth beneath, so this one hangs clear of it. */
  clearance?: number;
  /** A wall at this x (in the cloth's own space) that squashes the +x side flat. */
  wall?: number;
  /** Height of what the cloth lies on, in its own x and z; flat if left out. */
  base?: (x: number, z: number) => number;
  seed: number;
  /** Grid vertices per metre of cloth. */
  density?: number;
}

export interface Drape {
  /** Top, underside and hem, in material groups 0 (outside), 1 (underside), 0 (hem). */
  geometry: BufferGeometry;
  /** Height of the cloth's upper surface at a point on its flat top, to lay more cloth on. */
  surface: (x: number, z: number) => number;
  /** Radius of the cloth's outer surface over the edge, for laying more cloth on. */
  outerEdge: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth01 = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * Where a point of cloth `e` metres past an edge ends up: rolled round an
 * edge of `radius`, then hanging, swinging out a little as it falls. With a
 * `reach` above 1 the roll is a flattened quarter ellipse that carries the
 * cloth that much further out before it turns down, as a filled duvet does.
 */
function overEdge(
  e: number,
  radius: number,
  flare: number,
  reach = 1,
): { out: number; down: number } {
  if (e <= 0) return { out: 0, down: 0 };
  if (reach !== 1) {
    const steps = 40;
    let px = 0;
    let py = 0;
    let walked = 0;
    for (let k = 1; k <= steps; k++) {
      const phi = (k / steps) * (Math.PI / 2);
      const x = radius * reach * Math.sin(phi);
      const y = radius * (1 - Math.cos(phi));
      const seg = Math.hypot(x - px, y - py);
      if (walked + seg >= e) {
        const f = (e - walked) / seg;
        return { out: px + (x - px) * f, down: py + (y - py) * f };
      }
      walked += seg;
      px = x;
      py = y;
    }
    return { out: px + (e - walked) * flare, down: py + (e - walked) };
  }
  const roll = (Math.PI / 2) * radius;
  if (e < roll) {
    const a = e / radius;
    return { out: radius * Math.sin(a), down: radius * (1 - Math.cos(a)) };
  }
  const hang = e - roll;
  return { out: radius + hang * flare, down: radius + hang };
}

/** A few random sine waves added up: a smooth, repeatable field in [-1, 1]. */
export function folds(seed: number) {
  const rng = createRng(seed);
  const waves = Array.from({ length: 7 }, (_, i) => ({
    fx: (rng() - 0.5) * (4 + i * 3),
    fz: (rng() - 0.5) * (4 + i * 3),
    phase: rng() * Math.PI * 2,
    amp: 1 / (1 + i * 0.7),
  }));
  const total = waves.reduce((sum, w) => sum + w.amp, 0);
  return (x: number, z: number) =>
    waves.reduce((sum, w) => sum + w.amp * Math.sin(x * w.fx + z * w.fz + w.phase), 0) / total;
}

/**
 * Sharp creases where the cloth was pushed and slept on: short, slightly
 * bent ridges and valleys that fade out at both ends.
 */
export function creaseField(
  seed: number,
  count: number,
  width: number,
  length: number,
  amp: number,
) {
  const rng = createRng(seed);
  const creases = Array.from({ length: count }, () => {
    const angle = rng() * Math.PI;
    return {
      cx: (rng() - 0.5) * width,
      cz: (rng() - 0.5) * length,
      dx: Math.cos(angle),
      dz: Math.sin(angle),
      half: 0.1 + rng() * 0.28,
      w: 0.012 + rng() * 0.025,
      a: amp * (rng() < 0.65 ? 1 : -0.6) * (0.5 + rng() * 0.5),
      bend: (rng() - 0.5) * 3,
    };
  });
  return (x: number, z: number) => {
    let sum = 0;
    for (const c of creases) {
      const px = x - c.cx;
      const pz = z - c.cz;
      const along = px * c.dx + pz * c.dz;
      if (Math.abs(along) >= c.half) continue;
      const across = -px * c.dz + pz * c.dx + c.bend * along * along;
      const fade = 1 - (along / c.half) ** 2;
      sum += c.a * fade * fade * Math.exp(-((across / c.w) ** 2));
    }
    return sum;
  };
}

/** 1 on a stitch line every `cell` metres, falling to 0 a stitch-width away. */
function stitch(v: number, cell: number, width: number): number {
  const d = Math.abs(v / cell - Math.round(v / cell)) * cell;
  return Math.exp(-((d / width) ** 2));
}

/**
 * Builds a closed, thick cloth from its mid-surface: the outside, the
 * underside (offset either side along the surface normal by half the local
 * thickness) and a rounded hem joining them all round the edge.
 */
function shell(
  mid: Vector3[],
  thick: number[],
  uvs: [number, number][],
  nu: number,
  nv: number,
): BufferGeometry {
  const at = (i: number, j: number) => mid[clamp(j, 0, nv - 1) * nu + clamp(i, 0, nu - 1)];
  const normals: Vector3[] = [];
  const du = new Vector3();
  const dv = new Vector3();
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const n = new Vector3(0, 1, 0);
      const a = at(i + 1, j);
      const b = at(i - 1, j);
      const c = at(i, j + 1);
      const d = at(i, j - 1);
      if (a && b && c && d) {
        du.subVectors(a, b);
        dv.subVectors(c, d);
        n.crossVectors(dv, du);
        if (n.lengthSq() > 1e-12) n.normalize();
        else n.set(0, 1, 0);
      }
      normals.push(n);
    }
  }

  const positions: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const offsetPoint = (k: number, sign: number) => {
    const p = mid[k] ?? new Vector3();
    const n = normals[k] ?? new Vector3(0, 1, 0);
    const h = ((thick[k] ?? 0) / 2) * sign;
    positions.push(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h);
    const t = uvs[k] ?? [0, 0];
    uv.push(t[0], t[1]);
  };

  // Outside, then the underside wound the other way.
  for (let k = 0; k < nu * nv; k++) offsetPoint(k, 1);
  for (let k = 0; k < nu * nv; k++) offsetPoint(k, -1);
  const layer = nu * nv;
  for (let j = 0; j < nv - 1; j++) {
    for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i;
      const b = a + nu;
      const c = a + 1;
      const d = b + 1;
      index.push(a, b, c, b, d, c);
    }
  }
  const faces = index.length;
  for (let f = 0; f < faces; f += 3) {
    index.push((index[f] ?? 0) + layer, (index[f + 2] ?? 0) + layer, (index[f + 1] ?? 0) + layer);
  }

  // The hem: a half-round strip all the way round the edge.
  const loop: [number, number][] = [];
  for (let i = 0; i < nu - 1; i++) loop.push([i, 0]);
  for (let j = 0; j < nv - 1; j++) loop.push([nu - 1, j]);
  for (let i = nu - 1; i > 0; i--) loop.push([i, nv - 1]);
  for (let j = nv - 1; j > 0; j--) loop.push([0, j]);
  const rings = 5;
  const hemStart = positions.length / 3;
  const out = new Vector3();
  for (const [i, j] of loop) {
    const k = j * nu + i;
    const p = mid[k] ?? new Vector3();
    const n = normals[k] ?? new Vector3(0, 1, 0);
    const inner = at(
      i === 0 ? 1 : i === nu - 1 ? nu - 2 : i,
      j === 0 ? 1 : j === nv - 1 ? nv - 2 : j,
    );
    out.subVectors(p, inner ?? p);
    out.addScaledVector(n, -out.dot(n));
    if (out.lengthSq() > 1e-12) out.normalize();
    const h = (thick[k] ?? 0) / 2;
    const t = uvs[k] ?? [0, 0];
    for (let r = 0; r < rings; r++) {
      const phi = (r / (rings - 1)) * Math.PI;
      const up = Math.cos(phi) * h;
      const side = Math.sin(phi) * h * 0.8;
      positions.push(
        p.x + n.x * up + out.x * side,
        p.y + n.y * up + out.y * side,
        p.z + n.z * up + out.z * side,
      );
      uv.push(t[0] + r * 0.002, t[1]);
    }
  }
  const hemIndexStart = index.length;
  const v = (k: number) =>
    new Vector3(positions[k * 3] ?? 0, positions[k * 3 + 1] ?? 0, positions[k * 3 + 2] ?? 0);
  for (let l = 0; l < loop.length; l++) {
    const l2 = (l + 1) % loop.length;
    const [i, j] = loop[l] ?? [0, 0];
    const centre = mid[j * nu + i] ?? new Vector3();
    for (let r = 0; r < rings - 1; r++) {
      const a = hemStart + l * rings + r;
      const b = hemStart + l2 * rings + r;
      const c = a + 1;
      const d = b + 1;
      const pa = v(a);
      const face = new Vector3().subVectors(v(b), pa).cross(new Vector3().subVectors(v(c), pa));
      const facing = v(d).add(pa).multiplyScalar(0.5).sub(centre);
      if (face.dot(facing) >= 0) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.addGroup(0, faces, 0);
  geometry.addGroup(faces, faces, 1);
  geometry.addGroup(hemIndexStart, index.length - hemIndexStart, 0);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A thick sheet of cloth laid over a flat top (centred on the origin, at
 * y = 0 unless it has a base): soft rolling folds and pressed creases on
 * top, rolled over the edges and hanging in billowing vertical folds, the
 * corners dropping lower, optionally quilted and turned back at the head.
 */
export function drape(options: DrapeOptions): Drape {
  const { width, length, footDrop, thickness, puff, wrinkle, seed, base, turnBack, wall } = options;
  const [dropMinus, dropPlus] =
    typeof options.sideDrop === 'number' ? [options.sideDrop, options.sideDrop] : options.sideDrop;
  const headDrop = turnBack ? 0 : (options.headDrop ?? 0);
  const edge = options.edge ?? 0.03;
  const flare = options.flare ?? 0.2;
  const reach = options.reach ?? 1;
  const cornerFolds = options.cornerFolds ?? 0;
  const hangAmp = options.hang ?? 0.025;
  const clearance = options.clearance ?? 0;
  const density = options.density ?? 50;
  const halfW = width / 2;
  const halfL = length / 2;
  // The mid-surface rides this far above what it lies on.
  const offset = thickness / 2 + 0.002 + wrinkle;
  const rho = edge + offset;

  const soft = folds(seed);
  const pressed = creaseField(seed + 1, options.creases ?? 0, width, length, wrinkle * 1.4);
  const sway = folds(seed + 2);
  const lumps = folds(seed + 3);
  const flapFolds = folds(seed + 4);

  const baseAt = (x: number, z: number) =>
    base?.(clamp(x, -halfW, halfW), clamp(z, -halfL, halfL)) ?? 0;
  /** Rise of the mid-surface above its base on the flat top. */
  const rise = (x: number, z: number) => {
    const cx = clamp(x, -halfW, halfW);
    const cz = clamp(z, -halfL, halfL);
    const crown = puff * (1 - (Math.abs(cx) / halfW) ** 4) * (1 - (Math.abs(cz) / halfL) ** 6);
    return crown + soft(cx, cz) * wrinkle + pressed(cx, cz);
  };

  const r = thickness * 0.6 + 0.003;
  const foldAt = (s: number) =>
    turnBack
      ? halfL - Math.abs(turnBack.skew) * halfW + turnBack.skew * clamp(s, -halfW, halfW)
      : Infinity;
  const sMin = -halfW - dropMinus;
  const sMax = halfW + dropPlus;
  const tMin = -halfL - footDrop;
  const tMax = turnBack ? halfL + Math.PI * r + turnBack.length : halfL + headDrop;
  const nu = Math.max(8, Math.round((sMax - sMin) * density));
  const nv = Math.max(4, Math.round((tMax - tMin) * density));

  const mid: Vector3[] = [];
  const thick: number[] = [];
  const uvs: [number, number][] = [];
  for (let j = 0; j < nv; j++) {
    const t = tMin + ((tMax - tMin) * j) / (nv - 1);
    for (let i = 0; i < nu; i++) {
      const s = sMin + ((sMax - sMin) * i) / (nu - 1);

      // Turned back: over a half-round fold, then lying back towards the foot.
      let zt = t;
      let lift = 0;
      let flap = 0;
      const fold = foldAt(s);
      if (t > fold) {
        const along = t - fold;
        const a = Math.min(Math.PI, along / r);
        zt = along > Math.PI * r ? fold - (along - Math.PI * r) : fold + r * Math.sin(a);
        lift = r * (1 - Math.cos(a));
        flap = a / Math.PI;
      }

      const side = overEdge(Math.abs(s) - halfW, rho + lift, flare, reach);
      const foot = overEdge(-halfL - zt, rho, flare, reach);
      const head = overEdge(zt - halfL, rho, flare, reach);
      const end = Math.max(foot.down, head.down);
      // Corners hang lower, the spare cloth falling to a point.
      const down = Math.max(side.down, end) + 0.3 * Math.min(side.down, end);

      // Hanging cloth billows out in loose vertical folds, more the further it falls.
      const sideFall = smooth01((side.down - rho * 0.5) / 0.14);
      const endFall = smooth01((end - rho * 0.5) / 0.14);
      // Loose waves, plus rounder folds about a hand apart that wander as they fall.
      const hangFolds = (u: number, fall: number, key: number) =>
        0.5 +
        0.35 * sway(u * 4 + key, fall * 1.5) +
        0.3 * Math.sin(u * 22 + key + 4 * sway(u * 1.1 + key, fall * 0.8));
      const sideBillow =
        hangAmp * sideFall * hangFolds(t, side.down, Math.sign(s) * 7) +
        (clearance + hangAmp * flap) * sideFall;
      const endBillow = hangAmp * endFall * hangFolds(s, end, 13);

      // Where it hangs past a side and an end at once, the cloth falls round
      // the corner rather than keeping a square box corner, gathering into
      // folds that radiate from it and deepen as it falls.
      let sideOut = side.out;
      let endOut = foot.out + head.out;
      if (sideOut > 0 && endOut > 0) {
        const len = Math.hypot(sideOut, endOut);
        const psi = Math.atan2(endOut, sideOut);
        const gather = smooth01(Math.min(side.down, end) / 0.12);
        const fold = cornerFolds * gather * Math.sin(psi * 6);
        const scale = (Math.max(sideOut, endOut) + fold) / len;
        sideOut *= scale;
        endOut *= scale;
      }
      const x = Math.sign(s) * (Math.min(Math.abs(s), halfW) + sideOut + sideBillow);
      const endShift = endOut > 0 ? endOut + endBillow : 0;
      const z = clamp(zt, -halfL, halfL) + (foot.out > 0 ? -endShift : endShift);
      // Billowing takes up cloth, so the hem rises and waves.
      const hem = down - 0.5 * (sideBillow * (side.down > 0 ? 1 : 0) + endBillow);
      const y =
        baseAt(s, zt) +
        offset +
        rise(s, zt) +
        lift +
        flap * wrinkle * (0.6 + 0.6 * flapFolds(s * 1.5, t * 1.5)) -
        hem;

      // Filling: thinner along the stitching, lumpy, tapering to the hem.
      let h = thickness * (0.88 + 0.24 * lumps(s * 3, t * 3));
      if (options.quilt) {
        const { cell, depth } = options.quilt;
        const w = cell * 0.12;
        h *= 1 - depth * Math.max(stitch(s, cell, w), stitch(t, cell, w));
      }
      const toHem = Math.min(s - sMin, sMax - s, t - tMin, tMax - t);
      h *= 0.2 + 0.8 * smooth01(toHem / 0.09);

      let px = x;
      if (wall !== undefined && px > wall - h / 2) {
        // Squashed against the wall.
        h = Math.min(h, Math.max(0.006, (wall - halfW) * 0.25));
        px = Math.min(px, wall - h / 2 - 0.003);
      }

      mid.push(new Vector3(px, y, z));
      thick.push(h);
      uvs.push([(s - sMin) / (sMax - sMin), (t - tMin) / (tMax - tMin)]);
    }
  }

  return {
    geometry: shell(mid, thick, uvs, nu, nv),
    surface: (x, z) => baseAt(x, z) + offset + rise(x, z) + thickness / 2,
    outerEdge: rho + thickness / 2,
  };
}
