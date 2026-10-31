import { type BufferGeometry, CylinderGeometry, ExtrudeGeometry, Path, Shape } from 'three';

/** Adds a rounded rectangle, centred on (x, y), to a shape or hole path. */
export function roundedRect<T extends Path>(
  path: T,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): T {
  const r = Math.min(radius, width / 2, height / 2);
  const left = x - width / 2;
  const bottom = y - height / 2;
  path.moveTo(left + r, bottom);
  path.lineTo(left + width - r, bottom);
  path.absarc(left + width - r, bottom + r, r, -Math.PI / 2, 0, false);
  path.lineTo(left + width, bottom + height - r);
  path.absarc(left + width - r, bottom + height - r, r, 0, Math.PI / 2, false);
  path.lineTo(left + r, bottom + height);
  path.absarc(left + r, bottom + height - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(left, bottom + r);
  path.absarc(left + r, bottom + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

export interface Hole {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

/** A rounded plate with rounded-rectangle or round holes. */
export function plateShape(
  width: number,
  height: number,
  radius: number,
  holes: (Hole | { x: number; y: number; r: number })[] = [],
): Shape {
  const shape = roundedRect(new Shape(), 0, 0, width, height, radius);
  for (const hole of holes) {
    if ('r' in hole) {
      shape.holes.push(new Path().absarc(hole.x, hole.y, hole.r, 0, Math.PI * 2, true));
    } else {
      shape.holes.push(
        roundedRect(new Path(), hole.x, hole.y, hole.width, hole.height, hole.radius),
      );
    }
  }
  return shape;
}

/**
 * Extrudes a shape drawn in its own (x, y) by `depth` along +z, with a small
 * bevel, centred on z = 0.
 */
export function extrude(
  shape: Shape,
  depth: number,
  bevel = 0,
  curveSegments = 10,
): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.0001),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    bevelOffset: -bevel,
    curveSegments,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return geometry;
}

/**
 * A knurled thumbscrew head: a cylinder whose rim alternates in and out, so
 * it glints in fine lines like the real thing. Axis along y.
 */
export function knurledHead(radius: number, height: number, ridges = 30): BufferGeometry {
  const geometry = new CylinderGeometry(radius, radius, height, ridges * 2, 1);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const r = Math.hypot(x, z);
    if (r < radius * 0.5) continue;
    const step = Math.round(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * ridges * 2);
    const scale = step % 2 === 0 ? 1 : 0.9;
    position.setX(i, x * scale);
    position.setZ(i, z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}
