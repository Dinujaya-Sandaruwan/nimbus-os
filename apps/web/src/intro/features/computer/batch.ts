import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  Euler,
  type Material,
  Matrix4,
  type Mesh,
  Quaternion,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { makeMesh, type MeshOptions } from '@/intro/shared/render/meshes';

type Rotation = [number, number, number];

interface Entry {
  material: Material;
  options: MeshOptions;
  parts: BufferGeometry[];
}

const matrix = new Matrix4();
const quaternion = new Quaternion();
const euler = new Euler();
const scale = new Vector3(1, 1, 1);
const offset = new Vector3();

/**
 * Collects many small static parts and merges them into one mesh per
 * material, so a case full of screws, fins and pins costs a handful of draw
 * calls instead of hundreds.
 */
export class Batch {
  private readonly entries = new Map<Material, Entry>();

  /** Adds `geometry` (consumed) at a position and rotation, in the batch's space. */
  add(
    material: Material,
    geometry: BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    rotation?: Rotation,
    options: MeshOptions & { uv?: [number, number] } = {},
  ): void {
    let part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (part !== geometry) geometry.dispose();
    for (const name of Object.keys(part.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') part.deleteAttribute(name);
    }
    if (!part.hasAttribute('uv')) {
      const count = part.getAttribute('position').count;
      part.setAttribute('uv', new BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (options.uv) {
      const uv = part.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * options.uv[0], uv.getY(i) * options.uv[1]);
      }
    }
    part.clearGroups();
    euler.set(...(rotation ?? [0, 0, 0]));
    quaternion.setFromEuler(euler);
    offset.set(x, y, z);
    matrix.compose(offset, quaternion, scale);
    part = part.applyMatrix4(matrix);

    let entry = this.entries.get(material);
    if (!entry) {
      entry = { material, options: {}, parts: [] };
      this.entries.set(material, entry);
    }
    if (options.castShadow) entry.options.castShadow = true;
    entry.parts.push(part);
  }

  /** A box (rounded when `radius` is set). */
  box(
    material: Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    options: MeshOptions & {
      radius?: number;
      rotation?: Rotation;
      segments?: number;
      uv?: [number, number];
    } = {},
  ): void {
    const { radius = 0, segments = 2, rotation } = options;
    const geometry =
      radius > 0
        ? new RoundedBoxGeometry(w, h, d, segments, Math.min(radius, w / 2, h / 2, d / 2))
        : new BoxGeometry(w, h, d);
    this.add(material, geometry, x, y, z, rotation, options);
  }

  /** A cylinder whose axis runs along `axis`. */
  cylinder(
    material: Material,
    radius: number,
    length: number,
    axis: 'x' | 'y' | 'z',
    x: number,
    y: number,
    z: number,
    options: MeshOptions & { segments?: number; radiusTop?: number } = {},
  ): void {
    const geometry = new CylinderGeometry(
      options.radiusTop ?? radius,
      radius,
      length,
      options.segments ?? 16,
    );
    if (axis === 'x') geometry.rotateZ(-Math.PI / 2);
    if (axis === 'z') geometry.rotateX(Math.PI / 2);
    this.add(material, geometry, x, y, z, undefined, options);
  }

  /** Merges everything added so far into meshes, one per material. */
  build(defaults: MeshOptions = {}): Mesh[] {
    const meshes: Mesh[] = [];
    for (const entry of this.entries.values()) {
      const merged = mergeGeometries(entry.parts);
      entry.parts.forEach((part) => part.dispose());
      merged.computeBoundingSphere();
      meshes.push(
        makeMesh(merged, entry.material, {
          castShadow: entry.options.castShadow ?? defaults.castShadow ?? false,
          receiveShadow: defaults.receiveShadow ?? true,
        }),
      );
    }
    this.entries.clear();
    return meshes;
  }
}
