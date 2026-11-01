import {
  BoxGeometry,
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  type Material,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { fieldTexture } from '../textures/canvas';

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

export interface ContactShadowOptions {
  /** Footprint of the thing standing on the surface, in metres. */
  width: number;
  depth: number;
  /** Corner radius of the footprint; half the width makes it round. */
  radius?: number;
  /** How far the shadow fades out past the footprint. */
  spread?: number;
  /** Darkness right under the object, 0 to 1. */
  strength?: number;
}

/**
 * A soft dark smudge lying flat under a small prop, centred on the origin.
 * Screen-space AO barely darkens the floor of something only a few
 * centimetres tall, so without one a can or a duck seems to hover a hair
 * above the desk. Place it a fraction of a millimetre above the surface.
 */
export function contactShadow({
  width,
  depth,
  radius = 0,
  spread = 0.025,
  strength = 0.6,
}: ContactShadowOptions): Mesh {
  const fullWidth = width + spread * 2;
  const fullDepth = depth + spread * 2;
  const size = 64;
  const field = new Float32Array(size * size);
  const corner = Math.min(radius, width / 2, depth / 2);
  const halfX = width / 2 - corner;
  const halfZ = depth / 2 - corner;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = Math.abs(((col + 0.5) / size - 0.5) * fullWidth) - halfX;
      const z = Math.abs(((row + 0.5) / size - 0.5) * fullDepth) - halfZ;
      // Distance outside the rounded footprint; negative inside it.
      const outside = Math.hypot(Math.max(x, 0), Math.max(z, 0)) - corner;
      const fade = Math.min(1, Math.max(0, (spread - outside) / (spread * 1.5)));
      field[row * size + col] = fade * fade;
    }
  }
  const geometry = new PlaneGeometry(fullWidth, fullDepth).rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({
    color: '#000000',
    alphaMap: fieldTexture(field, size, (value) => value),
    opacity: strength,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return makeMesh(geometry, material, { castShadow: false, receiveShadow: false });
}
