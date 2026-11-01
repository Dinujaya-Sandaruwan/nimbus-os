import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { describe, expect, it } from 'vitest';

import { batchStatic, markBatchSafe } from './staticBatch';

const meshesOf = (root: Object3D): Mesh[] => {
  const out: Mesh[] = [];
  root.traverse((object) => {
    if ((object as Partial<Mesh>).isMesh === true) out.push(object as Mesh);
  });
  return out;
};

/** A room with one part (`depth` 1 clusters under it) holding the given meshes. */
function room(...meshes: Mesh[]): { root: Group; part: Group } {
  const root = new Group();
  const part = new Group();
  part.position.set(1, 0, 0);
  part.add(...meshes);
  root.add(part);
  return { root, part };
}

const at = (mesh: Mesh, x: number, y = 0, z = 0): Mesh => {
  mesh.position.set(x, y, z);
  return mesh;
};

const worldBox = (mesh: Mesh) => {
  const geometry = mesh.geometry;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) throw new Error('no box');
  mesh.updateWorldMatrix(true, false);
  return box.clone().applyMatrix4(mesh.matrixWorld);
};

describe('batchStatic', () => {
  it('merges meshes that share a material, where they were', () => {
    const material = new MeshStandardMaterial();
    const { root, part } = room(
      at(new Mesh(new BoxGeometry(1, 1, 1), material), 0),
      at(new Mesh(new BoxGeometry(1, 1, 1), material), 3),
    );
    const report = batchStatic(root, { depth: 1 });
    expect(report).toMatchObject({ merged: 2, batches: 1, tinted: 0, kept: 0 });
    const [merged] = meshesOf(root);
    expect(merged?.parent).toBe(part);
    expect(merged?.material).toBe(material);
    const box = worldBox(merged!);
    expect(box.min.toArray()).toEqual([0.5, -0.5, -0.5]);
    expect(box.max.toArray()).toEqual([4.5, 0.5, 0.5]);
  });

  it('moves colours into the vertices of parts that differ only in colour', () => {
    const { root } = room(
      at(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#ff0000' })), 0),
      at(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#0000ff' })), 2),
    );
    expect(batchStatic(root, { depth: 1 }).tinted).toBe(1);
    const [merged] = meshesOf(root);
    const material = merged?.material as MeshStandardMaterial;
    expect(material.vertexColors).toBe(true);
    expect(material.color.getHex()).toBe(0xffffff);
    const colours = merged?.geometry.getAttribute('color');
    expect(colours?.getX(0)).toBe(1);
    expect(colours?.getZ((colours.count || 1) - 1)).toBe(1);
  });

  it('leaves dynamic, kept, transparent and patched meshes alone', () => {
    const material = new MeshStandardMaterial();
    const dynamic = at(new Mesh(new BoxGeometry(), material), 0);
    dynamic.userData.dynamic = true;
    const kept = at(new Mesh(new BoxGeometry(), material), 1);
    const glass = new MeshStandardMaterial({ transparent: true });
    const patched = new MeshStandardMaterial();
    patched.onBeforeCompile = () => undefined;
    const { root } = room(
      dynamic,
      kept,
      at(new Mesh(new BoxGeometry(), material), 2),
      at(new Mesh(new BoxGeometry(), glass), 3),
      at(new Mesh(new BoxGeometry(), glass), 4),
      at(new Mesh(new BoxGeometry(), patched), 5),
      at(new Mesh(new BoxGeometry(), patched), 6),
    );
    // The one plain mesh left has nothing to merge with.
    expect(batchStatic(root, { depth: 1, keep: [kept] }).merged).toBe(0);
    expect(meshesOf(root)).toHaveLength(7);
  });

  it('never folds an instanced mesh into a merged one', () => {
    const material = new MeshStandardMaterial();
    const instanced = new InstancedMesh(new BoxGeometry(), material, 4);
    const { root } = room(instanced, at(new Mesh(new BoxGeometry(), material), 2));
    expect(batchStatic(root, { depth: 1 }).merged).toBe(0);
    expect(instanced.parent).not.toBeNull();
  });

  it('merges a patched material once it is vouched for', () => {
    const patched = markBatchSafe(new MeshStandardMaterial());
    patched.onBeforeCompile = () => undefined;
    const { root } = room(
      at(new Mesh(new BoxGeometry(), patched), 0),
      at(new Mesh(new BoxGeometry(), patched), 2),
    );
    expect(batchStatic(root, { depth: 1 }).merged).toBe(2);
  });

  it('keeps triangles facing out under a mirroring transform', () => {
    const material = new MeshStandardMaterial();
    const mirrored = at(new Mesh(new BoxGeometry(), material), 2);
    mirrored.scale.set(-1, 1, 1);
    const { root } = room(at(new Mesh(new BoxGeometry(), material), 0), mirrored);
    batchStatic(root, { depth: 1 });
    const merged = meshesOf(root)[0];
    if (!merged) throw new Error('nothing merged');
    const { geometry } = merged;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const index = geometry.index;
    if (!index) throw new Error('no index');
    const face = new Vector3();
    // Every triangle winds counter-clockwise around its own normal.
    for (let t = 0; t < index.count; t += 3) {
      const corners = [0, 1, 2].map((i) =>
        new Vector3().fromBufferAttribute(position, index.getX(t + i)),
      );
      const [p, q, r] = corners as [Vector3, Vector3, Vector3];
      face.crossVectors(new Vector3().subVectors(q, p), new Vector3().subVectors(r, p));
      const n = new Vector3().fromBufferAttribute(normal, index.getX(t));
      expect(face.dot(n)).toBeGreaterThan(0);
    }
  });
});
