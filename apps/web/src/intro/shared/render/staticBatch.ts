import {
  BufferAttribute,
  BufferGeometry,
  Matrix3,
  Matrix4,
  Mesh,
  MeshNormalMaterial,
  Object3D,
  Vector3,
} from 'three';
import type { Color, Material } from 'three';

import { fingerprint } from './materialDedupe';

/** What batchStatic did, for the dev bench. */
export interface BatchReport {
  /** Meshes folded into a merged one, and the merged meshes that replaced them. */
  merged: number;
  batches: number;
  /** Merged meshes that carry their parts' colours per vertex. */
  tinted: number;
  /** Meshes left as they were. */
  kept: number;
}

export interface BatchOptions {
  /**
   * How far below the root a cluster starts: every mesh under the same
   * object at this depth (a desk, a shelf) can be merged, so the frustum
   * still culls a part of the room that is out of view.
   */
  depth?: number;
  /** Subtrees to leave alone: things picked by the pointer, say. */
  keep?: readonly Object3D[];
}

/**
 * Marks an object whose visibility changes while the room runs (hidden
 * from a mirror, say), so its meshes are merged only with each other and
 * the merged ones stay under it.
 */
export function keepApart<T extends Object3D>(object: T): T {
  object.userData.keepApart = true;
  return object;
}

/**
 * Vouches for a material whose shader patch reads nothing per object, so
 * meshes drawn with it can still be merged. `tint` also lets parts that
 * differ only in colour share it, with the colour moved into the vertices:
 * only for a patch that leaves the diffuse colour alone.
 */
export function markBatchSafe<T extends Material>(material: T, { tint = false } = {}): T {
  material.userData.batchSafe = tint ? 'tint' : 'merge';
  return material;
}

interface Piece {
  mesh: Mesh;
  material: Material;
  /** Range of the index (or of the vertices, when there is none) it draws. */
  start: number;
  count: number;
}

interface Bucket {
  root: Object3D;
  template: Mesh;
  pieces: Piece[];
}

type Tintable = Material & { color: Color; vertexColors: boolean };

/** Left out when telling whether two materials differ only in colour. */
const COLOUR = new Set(['color']);

/**
 * Hundreds of small static parts each cost a draw call, twice over with the
 * ambient occlusion pass, and the CPU time of issuing them rivals the GPU
 * time of drawing them. This bakes meshes that share a material, shadow
 * flags, layers and vertex layout into one mesh per cluster, in the
 * cluster's own space. Parts whose materials differ only in colour share
 * one too, white, with each part's colour in its vertices: the shader
 * multiplies the two, so the result is the same.
 *
 * A mesh is left as it is when anything may change it per object while the
 * room runs: dynamic (it moves) or under a dynamic or hidden parent, picked
 * by the pointer (`keep`), drawn with its own callback or render order,
 * morphed, instanced or skinned, transparent, live (see `markLive`), or
 * with a shader patch not vouched for by `markBatchSafe`. Run it once the
 * room is built and before its programs are compiled.
 */
export function batchStatic(
  root: Object3D,
  { depth = 2, keep = [] }: BatchOptions = {},
): BatchReport {
  root.updateWorldMatrix(true, true);
  const kept = new Set<Object3D>();
  for (const object of keep) object.traverse((child) => kept.add(child));

  const functions = new Map<unknown, number>();
  const families = new Map<Material, string>();
  const familyOf = (material: Material): string => {
    let family = families.get(material);
    if (family === undefined) {
      const print = tintable(material) ? fingerprint(material, functions, COLOUR) : null;
      family = print === null ? material.uuid : `${material.type}|${print}`;
      families.set(material, family);
    }
    return family;
  };

  const buckets = new Map<string, Bucket>();
  let meshes = 0;
  visit(root, [], (mesh, path) => {
    meshes += 1;
    if (kept.has(mesh) || !mergeable(mesh)) return;
    const cluster = clusterOf(path, depth);
    // A colour already in the vertices, though unused, would be overwritten.
    const ownColours = mesh.geometry.attributes.color !== undefined;
    for (const piece of piecesOf(mesh)) {
      const family = ownColours ? piece.material.uuid : familyOf(piece.material);
      const key = keyOf(cluster, mesh, family);
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { root: cluster, template: mesh, pieces: [] };
        buckets.set(key, bucket);
      }
      bucket.pieces.push(piece);
    }
  });

  // Only meshes whose every part found company are replaced.
  const lonely = new Set<Mesh>();
  for (const bucket of buckets.values()) {
    if (bucket.pieces.length < 2) for (const piece of bucket.pieces) lonely.add(piece.mesh);
  }
  const replaced = new Set<Mesh>();
  const tints = new Map<string, Material>();
  let batches = 0;
  let tinted = 0;
  for (const bucket of buckets.values()) {
    const pieces = bucket.pieces.filter((piece) => !lonely.has(piece.mesh));
    const first = pieces[0]?.material;
    if (!first) continue;
    // Tint only where colours really differ: one material is drawn as it is.
    const tint = pieces.some((piece) => piece.material !== first);
    let material = first;
    if (tint) {
      const family = familyOf(first);
      material = tints.get(family) ?? whiteCopy(first as Tintable);
      tints.set(family, material);
      tinted += 1;
    }
    const merged = new Mesh(mergePieces(bucket.root, pieces, tint), material);
    const { template } = bucket;
    merged.name = `batch:${material.name || material.type}`;
    merged.castShadow = template.castShadow;
    merged.receiveShadow = template.receiveShadow;
    merged.frustumCulled = template.frustumCulled;
    merged.layers.mask = template.layers.mask;
    merged.userData.batched = pieces.length;
    bucket.root.add(merged);
    batches += 1;
    for (const piece of pieces) replaced.add(piece.mesh);
  }
  for (const mesh of replaced) remove(mesh);
  return { merged: replaced.size, batches, tinted, kept: meshes - replaced.size };
}

/** What buildNormalStandIns did, for the dev bench. */
export interface StandInReport {
  standIns: number;
  /** Meshes a stand-in draws for in the normal pass. */
  covered: number;
}

/** Never drawn with: the pass that draws stand-ins puts its own material on everything. */
const standInMaterial = new MeshNormalMaterial();

/**
 * The ambient occlusion draws the whole room a second time, every mesh with
 * one override material (its normals and depth), so what a mesh is drawn
 * with makes no difference there: only its triangles do. This merges the
 * triangles of all static meshes under one part of the room, whatever their
 * materials, into one stand-in per part that only that pass sees, on
 * `layer`. Every other object is put on `layer` too, so the pass still draws
 * whatever has no stand-in, except what writes no depth: an invisible click
 * target or an additive glow has no surface, and shading the wall around one
 * would draw its outline. The main pass, the shadow maps and the pointer
 * look at layer 0 alone, and the mirror only at what is on layer 0 too (see
 * chooseMirrored), so they never see a stand-in.
 *
 * Call after `batchStatic`, with the same `depth` and `keep`, and only
 * when nothing will be added to `root` afterwards: a later object would be
 * missing from the pass.
 */
export function buildNormalStandIns(
  root: Object3D,
  layer: number,
  { depth = 2, keep = [] }: BatchOptions = {},
): StandInReport {
  root.updateWorldMatrix(true, true);
  const kept = new Set<Object3D>();
  for (const object of keep) object.traverse((child) => kept.add(child));

  const buckets = new Map<string, { root: Object3D; frustumCulled: boolean; pieces: Piece[] }>();
  visit(root, [], (mesh, path) => {
    if (kept.has(mesh) || !standsInFor(mesh)) return;
    const cluster = clusterOf(path, depth);
    const key = `${cluster.id}|${mesh.frustumCulled}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { root: cluster, frustumCulled: mesh.frustumCulled, pieces: [] };
      buckets.set(key, bucket);
    }
    // Parts drawn with an invisible material aren't drawn by the pass either.
    bucket.pieces.push(...piecesOf(mesh).filter((piece) => piece.material.visible));
  });

  const covered = new Set<Object3D>();
  const standIns = new Set<Object3D>();
  for (const bucket of buckets.values()) {
    const meshes = new Set(bucket.pieces.map((piece) => piece.mesh));
    if (meshes.size < 2) continue;
    const standIn = new Mesh(
      mergePieces(bucket.root, bucket.pieces, false, ['normal', 'position']),
      standInMaterial,
    );
    standIn.name = 'normals stand-in';
    standIn.frustumCulled = bucket.frustumCulled;
    standIn.userData.standsInFor = meshes.size;
    bucket.root.add(standIn);
    standIns.add(standIn);
    for (const mesh of meshes) covered.add(mesh);
  }
  root.traverse((object) => {
    if (standIns.has(object)) object.layers.set(layer);
    else if (!covered.has(object) && !writesNoDepth(object)) object.layers.enable(layer);
  });
  return { standIns: standIns.size, covered: covered.size };
}

/** A mesh with no surface to shade: it adds to what's behind it, or draws nothing at all. */
function writesNoDepth(object: Object3D): boolean {
  const { material } = object as Partial<Mesh>;
  if (!material) return false;
  return [material].flat().every((one) => !one.depthWrite);
}

/** Whether the normal pass would draw `mesh` just as its triangles merged elsewhere. */
function standsInFor(mesh: Mesh): boolean {
  if (writesNoDepth(mesh)) return false;
  const own = (key: string): boolean => Object.prototype.hasOwnProperty.call(mesh, key);
  const geometry = mesh.geometry as BufferGeometry | undefined;
  if (!single(mesh) || !geometry?.attributes.position || !geometry.attributes.normal) {
    return false;
  }
  // A callback could move or change it; layer 0 is where the pass looks now.
  if (own('onBeforeRender') || own('onAfterRender') || (mesh.layers.mask & 1) === 0) return false;
  if (mesh.morphTargetInfluences || Object.keys(geometry.morphAttributes).length > 0) return false;
  if (geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) return false;
  if (Array.isArray(mesh.material) && geometry.groups.length === 0) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  // A material that refuses the override draws with its own shader there.
  return materials.every((material) => material.allowOverride);
}

/** Depth-first, with each mesh's ancestors from the root down. */
function visit(
  object: Object3D,
  path: Object3D[],
  found: (mesh: Mesh, path: Object3D[]) => void,
): void {
  if (object.userData.dynamic === true || !object.visible) return;
  if ((object as Partial<Mesh>).isMesh === true) found(object as Mesh, path);
  const next = [...path, object];
  // A copy: nothing is moved yet, but the list is read while walking.
  for (const child of [...object.children]) visit(child, next, found);
}

/** The object a mesh's merged copy lives under. */
function clusterOf(path: readonly Object3D[], depth: number): Object3D {
  let index = Math.min(depth, path.length - 1);
  for (let i = path.length - 1; i > index; i -= 1) {
    if (path[i]?.userData.keepApart === true) {
      index = i;
      break;
    }
  }
  const cluster = path[index];
  if (!cluster) throw new Error('A mesh with no parent cannot be batched');
  return cluster;
}

/**
 * A mesh drawn once from its own vertices. Instanced meshes say `Mesh` for
 * their type too, so the flags are what tell them apart.
 */
function single(mesh: Mesh): boolean {
  const kind = mesh as Mesh & {
    isInstancedMesh?: boolean;
    isBatchedMesh?: boolean;
    isSkinnedMesh?: boolean;
  };
  const geometry = mesh.geometry as BufferGeometry & { isInstancedBufferGeometry?: boolean };
  if (kind.isInstancedMesh === true || kind.isBatchedMesh === true) return false;
  return kind.isSkinnedMesh !== true && geometry.isInstancedBufferGeometry !== true;
}

function mergeable(mesh: Mesh): boolean {
  const own = (key: string): boolean => Object.prototype.hasOwnProperty.call(mesh, key);
  const geometry = mesh.geometry as BufferGeometry | undefined;
  if (!single(mesh) || !geometry?.attributes.position) return false;
  if (own('onBeforeRender') || own('onAfterRender') || mesh.renderOrder !== 0) return false;
  if (mesh.customDepthMaterial || mesh.customDistanceMaterial) return false;
  if (mesh.morphTargetInfluences || Object.keys(geometry.morphAttributes).length > 0) return false;
  if (geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) return false;
  if (Array.isArray(mesh.material) && geometry.groups.length === 0) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.every(mergeableMaterial);
}

function patched(material: Material): boolean {
  return Object.prototype.hasOwnProperty.call(material, 'onBeforeCompile');
}

function mergeableMaterial(material: Material): boolean {
  const shader = material as Material & { isShaderMaterial?: boolean };
  if (shader.isShaderMaterial || material.userData.live === true) return false;
  if (material.transparent || !material.visible) return false;
  return !patched(material) || material.userData.batchSafe !== undefined;
}

/** Whether the colour can move into the vertices: the lit materials, unpatched or vouched for. */
function tintable(material: Material): material is Tintable {
  const lit = material as Material & {
    isMeshStandardMaterial?: boolean;
    isMeshLambertMaterial?: boolean;
    isMeshPhongMaterial?: boolean;
    vertexColors?: boolean;
  };
  const kind = lit.isMeshStandardMaterial || lit.isMeshLambertMaterial || lit.isMeshPhongMaterial;
  if (kind !== true || lit.vertexColors) return false;
  return !patched(material) || material.userData.batchSafe === 'tint';
}

/** A shared copy of `material` in white that takes its colour from the vertices. */
function whiteCopy(material: Tintable): Material {
  const copy = material.clone();
  copy.color.set(0xffffff);
  copy.vertexColors = true;
  // Hooks aren't copied by clone.
  if (patched(material)) {
    const hooks = material as Pick<Material, 'onBeforeCompile' | 'customProgramCacheKey'>;
    Object.assign(copy, {
      onBeforeCompile: hooks.onBeforeCompile,
      customProgramCacheKey: hooks.customProgramCacheKey,
    });
  }
  copy.name = `${material.name || material.type} (tinted)`;
  return copy;
}

function piecesOf(mesh: Mesh): Piece[] {
  const geometry = mesh.geometry;
  const total = geometry.index ? geometry.index.count : (geometry.attributes.position?.count ?? 0);
  if (!Array.isArray(mesh.material)) {
    return [{ mesh, material: mesh.material, start: 0, count: total }];
  }
  const materials = mesh.material;
  return geometry.groups.flatMap((group) => {
    const material = materials[group.materialIndex ?? 0];
    if (!material) return [];
    const start = Math.max(0, group.start);
    return [{ mesh, material, start, count: Math.min(group.count, total - start) }];
  });
}

function keyOf(cluster: Object3D, mesh: Mesh, family: string): string {
  const attributes = mesh.geometry.attributes;
  const layout = Object.keys(attributes)
    .sort()
    .map((name) => `${name}${attributes[name]?.itemSize ?? 0}`)
    .join(',');
  const flags = `${mesh.castShadow}${mesh.receiveShadow}${mesh.frustumCulled}${mesh.layers.mask}`;
  return `${cluster.id}|${flags}|${layout}|${family}`;
}

const toCluster = new Matrix4();
const normalMatrix = new Matrix3();
const linear = new Matrix3();
const vector = new Vector3();

/**
 * One geometry from every piece, moved into the cluster's space; with
 * `tint`, each piece's material colour goes into a colour attribute.
 * `only` keeps just those attributes, which every piece must have.
 */
function mergePieces(
  cluster: Object3D,
  pieces: readonly Piece[],
  tint: boolean,
  only?: readonly string[],
): BufferGeometry {
  const first = pieces[0]?.mesh.geometry;
  if (!first) throw new Error('Nothing to merge');
  const names = only ? [...only] : Object.keys(first.attributes).sort();
  const sizes = names.map((name) => first.attributes[name]?.itemSize ?? 0);

  // Which source vertices each piece uses, in order of first use.
  const plans = pieces.map((piece) => {
    const { index } = piece.mesh.geometry;
    const corners = new Uint32Array(piece.count);
    for (let i = 0; i < piece.count; i += 1) {
      corners[i] = index ? index.getX(piece.start + i) : piece.start + i;
    }
    const order: number[] = [];
    const slot = new Map<number, number>();
    for (const vertex of corners) {
      if (!slot.has(vertex)) {
        slot.set(vertex, order.length);
        order.push(vertex);
      }
    }
    return { corners, order, slot };
  });
  const vertexCount = plans.reduce((sum, plan) => sum + plan.order.length, 0);
  const indexCount = plans.reduce((sum, plan) => sum + plan.corners.length, 0);
  const arrays = sizes.map((size) => new Float32Array(vertexCount * size));
  const colours = tint ? new Float32Array(vertexCount * 3) : null;
  const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);

  const inverse = new Matrix4().copy(cluster.matrixWorld).invert();
  let vertexBase = 0;
  let indexBase = 0;
  pieces.forEach((piece, p) => {
    const plan = plans[p];
    if (!plan) return;
    const { attributes } = piece.mesh.geometry;
    toCluster.multiplyMatrices(inverse, piece.mesh.matrixWorld);
    normalMatrix.getNormalMatrix(toCluster);
    linear.setFromMatrix4(toCluster);
    // A mirroring transform turns triangles inside out, which the renderer
    // undoes per object; baked in, the winding has to be reversed instead.
    const mirrored = toCluster.determinant() < 0;

    names.forEach((name, a) => {
      const source = attributes[name];
      const target = arrays[a];
      const size = sizes[a] ?? 0;
      if (!source || !target) return;
      plan.order.forEach((vertex, v) => {
        const at = (vertexBase + v) * size;
        if (name === 'position' || name === 'normal' || name === 'tangent') {
          vector.set(source.getX(vertex), source.getY(vertex), source.getZ(vertex));
          if (name === 'position') vector.applyMatrix4(toCluster);
          else if (name === 'normal') vector.applyMatrix3(normalMatrix).normalize();
          else vector.applyMatrix3(linear).normalize();
          target[at] = vector.x;
          target[at + 1] = vector.y;
          target[at + 2] = vector.z;
          if (size === 4) target[at + 3] = source.getW(vertex);
          return;
        }
        target[at] = source.getX(vertex);
        if (size > 1) target[at + 1] = source.getY(vertex);
        if (size > 2) target[at + 2] = source.getZ(vertex);
        if (size > 3) target[at + 3] = source.getW(vertex);
      });
    });
    if (colours) {
      const { color } = piece.material as Tintable;
      for (let v = 0; v < plan.order.length; v += 1) color.toArray(colours, (vertexBase + v) * 3);
    }

    const { corners, slot } = plan;
    for (let i = 0; i < corners.length; i += 1) {
      // Swap the last two corners of each triangle when mirrored.
      const corner = mirrored && i % 3 > 0 ? i + (i % 3 === 1 ? 1 : -1) : i;
      indices[indexBase + i] = vertexBase + (slot.get(corners[corner] ?? 0) ?? 0);
    }
    vertexBase += plan.order.length;
    indexBase += corners.length;
  });

  const geometry = new BufferGeometry();
  names.forEach((name, a) => {
    const array = arrays[a];
    if (array) geometry.setAttribute(name, new BufferAttribute(array, sizes[a] ?? 1));
  });
  if (colours) geometry.setAttribute('color', new BufferAttribute(colours, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Takes a merged mesh out, leaving its children where they were. */
function remove(mesh: Mesh): void {
  const parent = mesh.parent;
  if (!parent) return;
  if (mesh.children.length === 0) {
    parent.remove(mesh);
    return;
  }
  const stand = new Object3D();
  stand.name = mesh.name;
  stand.position.copy(mesh.position);
  stand.quaternion.copy(mesh.quaternion);
  stand.scale.copy(mesh.scale);
  stand.matrix.copy(mesh.matrix);
  stand.matrixWorld.copy(mesh.matrixWorld);
  stand.userData = mesh.userData;
  stand.layers.mask = mesh.layers.mask;
  for (const child of [...mesh.children]) stand.add(child);
  parent.children[parent.children.indexOf(mesh)] = stand;
  stand.parent = parent;
  mesh.parent = null;
}
