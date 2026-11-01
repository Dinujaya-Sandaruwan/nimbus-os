import type { Material, Object3D } from 'three';

/** Bookkeeping fields that say nothing about how a material draws. */
const IGNORED = new Set(['uuid', 'id', 'name', 'version', 'userData', '_listeners']);

interface Drawable extends Object3D {
  material?: Material | Material[];
}

/** What dedupeMaterials did, for the dev bench. */
export interface DedupeReport {
  before: number;
  after: number;
  /** Materials left alone because something changes them while the room runs. */
  live: number;
}

/**
 * Many builders make the same material again for each part (`plastic('#222')`
 * per screw), so the room holds hundreds of materials where a fraction would
 * do. Sharing one instance per look lets static batching merge their meshes
 * and gives the renderer fewer materials to switch between and compile.
 *
 * Two materials count as the same when every property that affects drawing
 * is equal: values by value, colours and vectors by component, textures and
 * functions (`onBeforeCompile` and friends) by identity. Shader materials,
 * whose uniforms may be shared and written per object, are left alone.
 *
 * A material changed while the room runs must keep its own instance, or the
 * parts that merely looked like it would change with it. Those are the ones
 * flagged `userData.live` (see `markLive`), and any that `exercise` changes:
 * it should put the room through what it does over time (the daylight fade),
 * and is run once with every material's fingerprint taken before and after
 * each step. It must leave the room as it found it.
 */
export function dedupeMaterials(
  root: Object3D,
  exercise?: (step: () => void) => void,
): DedupeReport {
  const all = new Set<Material>();
  root.traverse((object) => {
    for (const material of materialsOf(object)) all.add(material);
  });

  const functions = new Map<unknown, number>();
  const prints = new Map<Material, string>();
  for (const material of all) {
    const print = fingerprint(material, functions);
    if (print !== null) prints.set(material, print);
  }
  const live = new Set<Material>();
  for (const material of all) if (material.userData.live === true) live.add(material);
  exercise?.(() => {
    for (const [material, print] of prints) {
      if (!live.has(material) && fingerprint(material, functions) !== print) live.add(material);
    }
  });

  const canonical = new Map<string, Material>();
  const replace = new Map<Material, Material>();
  for (const [material, print] of prints) {
    if (live.has(material)) continue;
    const key = `${material.type}|${print}`;
    const first = canonical.get(key);
    if (first) replace.set(material, first);
    else canonical.set(key, material);
  }
  root.traverse((object) => {
    const mesh = object as Drawable;
    if (!mesh.material) return;
    mesh.material = Array.isArray(mesh.material)
      ? mesh.material.map((material) => replace.get(material) ?? material)
      : (replace.get(mesh.material) ?? mesh.material);
  });
  // Flagged too, so static batching leaves them alone as well.
  for (const material of live) material.userData.live = true;
  return { before: all.size, after: all.size - replace.size, live: live.size };
}

function materialsOf(object: Drawable): Material[] {
  if (!object.material) return [];
  return Array.isArray(object.material) ? object.material : [object.material];
}

/**
 * A string equal for two materials exactly when they draw the same; null to
 * leave it alone. `functions` numbers hooks by identity and must be reused
 * across the materials compared; `ignore` names more properties to leave out.
 */
export function fingerprint(
  material: Material,
  functions: Map<unknown, number>,
  ignore: ReadonlySet<string> = new Set(),
): string | null {
  if ((material as Material & { isShaderMaterial?: boolean }).isShaderMaterial) return null;
  const record = material as unknown as Record<string, unknown>;
  const parts: string[] = [];
  for (const name of Object.keys(record).sort()) {
    if (IGNORED.has(name) || ignore.has(name)) continue;
    parts.push(`${name}=${describe(record[name], functions, 0)}`);
  }
  return parts.join(';');
}

function describe(value: unknown, functions: Map<unknown, number>, depth: number): string {
  if (value === null || value === undefined) return '-';
  switch (typeof value) {
    case 'number':
    case 'boolean':
    case 'string':
      return JSON.stringify(value);
    case 'function': {
      let id = functions.get(value);
      if (id === undefined) {
        id = functions.size + 1;
        functions.set(value, id);
      }
      return `fn${id}`;
    }
    case 'object': {
      const object = value as Record<string, unknown> & { isTexture?: boolean; uuid?: string };
      // Textures by identity: two canvases painted alike are still two uploads.
      if (object.isTexture) return `tex:${object.uuid ?? ''}`;
      if (depth > 3) return '?';
      if (Array.isArray(value)) {
        return `[${value.map((item) => describe(item, functions, depth + 1)).join(',')}]`;
      }
      const keys = Object.keys(object).sort();
      const inner = keys.map((key) => `${key}:${describe(object[key], functions, depth + 1)}`);
      return `${object.constructor.name}{${inner.join(',')}}`;
    }
    default:
      return '?';
  }
}
