import { BoxGeometry, type BufferGeometry, PlaneGeometry } from 'three';

import { createRng } from '@/intro/shared/textures/noise';

export interface DrapeOptions {
  /** Size of the flat top the cloth lies on: across (x) and along (z). */
  width: number;
  length: number;
  /** How far the cloth hangs down past the long sides, the foot (-z) and head (+z) ends. */
  sideDrop: number;
  footDrop: number;
  headDrop?: number;
  /** Rise of the top in the middle, for a filled duvet; 0 for a thin throw. */
  puff: number;
  /** Height of the loose folds and creases. */
  wrinkle: number;
  seed: number;
  /** Height of what the cloth lies on, in its own x and z; flat if left out. */
  base?: (x: number, z: number) => number;
}

/** Radius of the roll where the cloth goes over an edge. */
const EDGE = 0.045;

/**
 * Where a point of cloth `e` metres past an edge ends up: rolled round the
 * edge, then hanging, swinging out a little as it falls.
 */
function overEdge(e: number): { out: number; down: number } {
  if (e <= 0) return { out: 0, down: 0 };
  const roll = (Math.PI / 2) * EDGE;
  if (e < roll) {
    const a = e / EDGE;
    return { out: EDGE * Math.sin(a), down: EDGE * (1 - Math.cos(a)) };
  }
  const hang = e - roll;
  return { out: EDGE + hang * 0.1, down: EDGE + hang };
}

/** A few random sine waves added up: a smooth, repeatable field of folds. */
function folds(seed: number) {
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
 * Height of a drape's top above what it lies on, at a point on the top in
 * its own x and z: the filled crown plus the creases. Lets another cloth be
 * laid on this one.
 */
export function drapeSurface(options: DrapeOptions): (x: number, z: number) => number {
  const { width, length, puff, wrinkle, seed, base } = options;
  const field = folds(seed);
  return (x, z) => {
    const cx = Math.max(-width / 2, Math.min(width / 2, x));
    const cz = Math.max(-length / 2, Math.min(length / 2, z));
    const across = Math.abs(cx) / (width / 2);
    const along = Math.abs(cz) / (length / 2);
    const crown = puff * (1 - across ** 4) * (1 - along ** 6);
    return crown + field(cx, cz) * wrinkle + (base?.(cx, cz) ?? 0);
  };
}

/**
 * A sheet of cloth laid over a top (centred on the origin, at y = 0 unless
 * it has a base) that rolls over the long sides and the ends and hangs down,
 * with soft folds all over and ripples in the hanging parts.
 */
export function drape(options: DrapeOptions): BufferGeometry {
  const { width, length, sideDrop, footDrop, wrinkle, seed } = options;
  const headDrop = options.headDrop ?? 0;
  const geometry = new PlaneGeometry(
    width + 2 * sideDrop,
    length + footDrop + headDrop,
    Math.round(72 * Math.max(1, (width + 2 * sideDrop) / 1.2)),
    Math.round(72 * Math.max(0.3, (length + footDrop + headDrop) / 1.6)),
  );
  geometry.rotateX(-Math.PI / 2);
  // Shift so the foot drop sits past -length/2 and the head drop past +length/2.
  geometry.translate(0, 0, (headDrop - footDrop) / 2);
  const top = drapeSurface(options);
  const ripple = folds(seed + 1);
  const position = geometry.attributes.position;
  if (!position) return geometry;

  for (let i = 0; i < position.count; i++) {
    const s = position.getX(i);
    const t = position.getZ(i);
    const side = overEdge(Math.abs(s) - width / 2);
    const foot = overEdge(-length / 2 - t);
    const head = overEdge(t - length / 2);
    const hanging = Math.max(side.down, foot.down, head.down);
    // Hanging cloth ripples in and out instead of up and down.
    const sway = ripple(s * 2, t * 2) * wrinkle * 1.6 * Math.min(1, hanging * 8);

    const x = Math.sign(s) * (Math.min(Math.abs(s), width / 2) + side.out + (side.down ? sway : 0));
    const z =
      Math.max(-length / 2, Math.min(length / 2, t)) -
      foot.out +
      head.out -
      (foot.down ? sway : 0) +
      (head.down ? sway : 0);
    const y = top(s, t) - side.down - foot.down - head.down;
    position.setXYZ(i, x, y, z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A pillow: a box whose faces swell in the middle and pinch to a seam
 * round the edge, like a stuffed case.
 */
export function pillow(width: number, height: number, depth: number, seed: number): BufferGeometry {
  const geometry = new BoxGeometry(width, height, depth, 24, 6, 18);
  const position = geometry.attributes.position;
  const field = folds(seed);
  if (position) {
    for (let i = 0; i < position.count; i++) {
      const nx = position.getX(i) / (width / 2);
      const ny = position.getY(i) / (height / 2);
      const nz = position.getZ(i) / (depth / 2);
      // Full in the middle, flat at the seam.
      const fill = (1 - nx ** 6) * (1 - nz ** 6);
      const squash = 0.22 + 0.78 * fill;
      // Corners pull in a little, so the case does not end in sharp points.
      const tuck = 1 - 0.07 * (nx * nz) ** 4;
      const dent = field(nx, nz) * 0.12 * fill;
      position.setXYZ(
        i,
        position.getX(i) * (1 - 0.06 * Math.abs(ny)) * tuck,
        position.getY(i) * squash * (1 + dent),
        position.getZ(i) * (1 - 0.06 * Math.abs(ny)) * tuck,
      );
    }
    geometry.computeVertexNormals();
  }
  return geometry;
}
