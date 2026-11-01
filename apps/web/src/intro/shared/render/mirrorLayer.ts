import { type Material, type Mesh, type Object3D, Sphere } from 'three';

/**
 * The camera layer a mirror draws the room from (see `chooseMirrored`): the
 * lights and everything big or bright enough to show in a faint reflection.
 */
export const MIRROR_LAYER = 29;

export interface MirrorReport {
  /** Meshes on the mirror's layer. */
  shown: number;
  /** Meshes too small and dull to show in it. */
  left: number;
}

const sphere = new Sphere();

/**
 * Puts the lights and every mesh that would show in a mirror on
 * `MIRROR_LAYER`. A reflection seen through glass, at half resolution and
 * softened, is a faint second room: walls, furniture and lamps read in it,
 * but a pen or a screw is under a pixel there and still costs a draw call.
 * So meshes whose bounds are smaller than `minRadius` (in metres) are left
 * out, or than `minTexturedRadius` for textured ones, whose printed detail
 * (book spines, labels) shows at smaller sizes than a plain colour. Meshes
 * that glow (unlit, emissive or live materials) show at any size. Objects
 * off layer 0 (the ambient occlusion's stand-ins) stay off it too.
 *
 * With the defaults the window's mirror leaves out 63 of the room's draws
 * and every bench pose matches drawing them all; a single 10 cm cut-off
 * already left books and a few props missing in the corner view.
 *
 * Call once the room is complete and before it is first drawn: anything
 * added later is missing from the mirror.
 */
export function chooseMirrored(
  root: Object3D,
  { minRadius = 0.06, minTexturedRadius = 0.03 } = {},
): MirrorReport {
  root.updateWorldMatrix(true, true);
  let shown = 0;
  let left = 0;
  root.traverse((object) => {
    if ((object.layers.mask & 1) === 0) return;
    const mesh = object as Partial<Mesh>;
    if (mesh.isMesh !== true) {
      object.layers.enable(MIRROR_LAYER);
      return;
    }
    const least = textured(object as Mesh) ? minTexturedRadius : minRadius;
    if (bright(object as Mesh) || radiusOf(object as Mesh) >= least) {
      object.layers.enable(MIRROR_LAYER);
      shown += 1;
    } else {
      left += 1;
    }
  });
  return { shown, left };
}

/** The radius of the mesh's bounds in the world; Infinity when it has none to measure. */
function radiusOf(mesh: Mesh): number {
  const instanced = mesh as Mesh & { isInstancedMesh?: boolean };
  if (instanced.isInstancedMesh === true) return Infinity;
  const geometry = mesh.geometry;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  if (!geometry.boundingSphere) return Infinity;
  return sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld).radius;
}

function textured(mesh: Mesh): boolean {
  const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some((material) => Boolean((material as Material & { map?: unknown }).map));
}

function bright(mesh: Mesh): boolean {
  const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some((material) => {
    const lit = material as Material & {
      isMeshBasicMaterial?: boolean;
      emissive?: { r: number; g: number; b: number };
      emissiveIntensity?: number;
      emissiveMap?: unknown;
    };
    if (lit.isMeshBasicMaterial === true || material.userData.live === true) return true;
    if ((material as Material & { isShaderMaterial?: boolean }).isShaderMaterial) return true;
    const { emissive, emissiveIntensity = 1 } = lit;
    if (!emissive || emissiveIntensity <= 0) return false;
    return emissive.r + emissive.g + emissive.b > 0 || Boolean(lit.emissiveMap);
  });
}
