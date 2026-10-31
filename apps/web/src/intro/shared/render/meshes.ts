import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  type Material,
  Mesh,
  type Object3D,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export interface MeshOptions {
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function makeMesh(
  geometry: BufferGeometry,
  material: Material | Material[],
  { castShadow = true, receiveShadow = true }: MeshOptions = {},
): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

/** Box, with rounded edges when `radius` is set (rounded edges catch highlights). */
export function box(
  width: number,
  height: number,
  depth: number,
  material: Material | Material[],
  options: MeshOptions & { radius?: number; segments?: number } = {},
): Mesh {
  const { radius = 0, segments = 2 } = options;
  const geometry =
    radius > 0
      ? new RoundedBoxGeometry(width, height, depth, segments, radius)
      : new BoxGeometry(width, height, depth);
  return makeMesh(geometry, material, options);
}

const UP = new Vector3(0, 1, 0);

/** Cylinder running from `from` to `to` (arms, legs, rods). */
export function rod(
  from: Vector3,
  to: Vector3,
  radius: number,
  material: Material,
  options: MeshOptions & { radialSegments?: number } = {},
): Mesh {
  const length = from.distanceTo(to);
  const mesh = makeMesh(
    new CylinderGeometry(radius, radius, length, options.radialSegments ?? 12),
    material,
    options,
  );
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize());
  return mesh;
}

/** Tube along a smooth curve through `points` (cables, cords, neon). */
export function tube(
  points: Vector3[],
  radius: number,
  material: Material,
  options: MeshOptions & { segments?: number; radialSegments?: number } = {},
): Mesh {
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  return makeMesh(
    new TubeGeometry(curve, options.segments ?? 48, radius, options.radialSegments ?? 8, false),
    material,
    options,
  );
}

/** Positions (and optionally rotates) an object, returning it for chaining. */
export function place<T extends Object3D>(
  object: T,
  x: number,
  y: number,
  z: number,
  rotation?: [number, number, number],
): T {
  object.position.set(x, y, z);
  if (rotation) object.rotation.set(rotation[0], rotation[1], rotation[2]);
  return object;
}

/** Marks an object whose transform changes at runtime. */
export function markDynamic<T extends Object3D>(object: T): T {
  object.userData.dynamic = true;
  return object;
}

/**
 * Most of the room never moves, so its local matrices are computed once
 * instead of every frame. Objects flagged with `markDynamic` keep updating.
 */
export function freezeStatic(root: Object3D): void {
  root.traverse((object) => {
    if (object.userData.dynamic === true) return;
    object.updateMatrix();
    object.matrixAutoUpdate = false;
  });
}
