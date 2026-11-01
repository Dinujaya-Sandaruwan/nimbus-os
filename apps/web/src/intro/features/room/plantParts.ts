import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  type Material,
  Matrix4,
  type Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RingGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';
import { markBatchSafe } from '@/intro/shared/render/staticBatch';
import { createRng } from '@/intro/shared/textures/noise';

import { type LeafTextures, soilTexture } from './plantTextures';

/** Shape of one leaf blade, before it is posed on the plant. */
export interface LeafSpec {
  length: number;
  width: number;
  /** Share of the blade lying behind the stalk (heart-shaped lobes), 0 to 1. */
  base?: number;
  /** Grid resolution along and across the blade. */
  along?: number;
  across?: number;
  /** V-fold along the midrib: each edge rises by `fold` times its distance from it. */
  fold?: number;
  /** Edges rise (positive) or droop (negative) by this much, in metres, easing in from the midrib. */
  cup?: number;
  /** Total bend of the midrib in radians; positive curls the tip below the leaf's face. */
  bend?: number;
  /** Twist about the midrib at the tip, in radians. */
  twist?: number;
  /** Ripple along the margin, in metres. */
  wave?: number;
  seed?: number;
  /**
   * The texture's outline widths per row (see LeafTextures.widths): the grid
   * then hugs the blade instead of spanning the whole texture, so passes that
   * ignore the alpha cut-out (ambient occlusion) still see a leaf, not a card.
   */
  widths?: Float32Array;
}

/** Widest the outline gets between the grid rows either side of `row`. */
function rowReach(widths: Float32Array | undefined, row: number, step: number): number {
  if (!widths || widths.length === 0) return 0.5;
  const last = widths.length - 1;
  const from = Math.max(0, Math.floor((row - step) * last));
  const to = Math.min(last, Math.ceil((row + step) * last));
  let reach = 0;
  for (let y = from; y <= to; y++) reach = Math.max(reach, widths[y] ?? 0);
  return Math.max(0.004, reach);
}

/**
 * Leaf blade as a bent grid: the stalk joins at the origin, the midrib runs
 * along +z and the upper face looks along +y. The texture's alpha cuts out
 * the finer outline (and any holes).
 */
export function leafGeometry(spec: LeafSpec): BufferGeometry {
  const {
    length,
    width,
    base = 0,
    along = 8,
    across = 6,
    fold = 0,
    cup = 0,
    bend = 0,
    twist = 0,
    wave = 0,
    seed = 1,
    widths,
  } = spec;
  const rng = createRng(seed);
  const phase = rng() * Math.PI * 2;
  const half = width / 2;
  const front = Math.max(1e-3, (1 - base) * length);
  const k = bend / front;

  const positions: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i <= along; i++) {
    const row = i / along;
    const s = (row - base) * length;
    const angle = k * s;
    const straight = Math.abs(k) < 1e-6;
    const mz = straight ? s : Math.sin(angle) / k;
    const my = straight ? 0 : -(1 - Math.cos(angle)) / k;
    const ny = Math.cos(angle);
    const nz = Math.sin(angle);
    const turn = (twist * Math.max(0, s)) / front;
    const reach = rowReach(widths, row, 1 / along);
    for (let j = 0; j <= across; j++) {
      const v = (j / across) * 2 - 1;
      const x = v * reach * width;
      const a = Math.abs(x) / half;
      const lift =
        fold * Math.abs(x) +
        cup * a * a +
        wave * a * a * Math.sin((s / length) * 15 + phase + v * 1.7);
      const cx = x * Math.cos(turn) - lift * Math.sin(turn);
      const cy = x * Math.sin(turn) + lift * Math.cos(turn);
      positions.push(cx, my + ny * cy, mz + nz * cy);
      uvs.push(0.5 + v * reach, row);
    }
  }

  const index: number[] = [];
  const stride = across + 1;
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const UP = new Vector3(0, 1, 0);

/**
 * Turns a leaf mesh so its midrib points along `direction` with its face as
 * close to `facing` as the midrib allows, then rolls it about the midrib.
 */
export function aimLeaf(mesh: Mesh, direction: Vector3, facing = UP, roll = 0): void {
  const z = direction.clone().normalize();
  const y = facing.clone().sub(z.clone().multiplyScalar(facing.dot(z)));
  if (y.lengthSq() < 1e-6) y.set(1, 0, 0);
  y.normalize();
  const x = new Vector3().crossVectors(y, z);
  mesh.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
  if (roll) mesh.rotateZ(roll);
}

/** A leaf's surface plus its outline, which the leaf's mesh is fitted to. */
export interface LeafLook {
  material: MeshPhysicalMaterial;
  widths: Float32Array;
  /** Set while the leaf is drawn into the ambient occlusion's normal buffer. */
  normalPass: { value: boolean };
}

/**
 * Leaf surface: waxy, a touch of sheen at grazing angles, and a paler, less
 * saturated underside (seen when a leaf turns away from the camera).
 */
export function leafLook(
  textures: LeafTextures,
  options: { roughness?: number; clearcoat?: number; bump?: number } = {},
): LeafLook {
  const { roughness = 0.6, clearcoat = 0.2, bump = 1 } = options;
  const material = new MeshPhysicalMaterial({
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: bump,
    alphaTest: 0.5,
    side: DoubleSide,
    roughness,
    metalness: 0,
    clearcoat,
    clearcoatRoughness: 0.45,
    sheen: 0.35,
    sheenRoughness: 0.6,
    sheenColor: '#c6dca8',
    envMapIntensity: 0.8,
  });
  // The ambient-occlusion pass draws the scene with one shared normal
  // material, which knows nothing of the alpha cut-out: every leaf went in as
  // its whole card, and the occlusion round that card's outline painted a pale
  // halo just off each leaf's edge. So leaves opt out of the override and, in
  // that pass, write their own view normals with the cut-out still applied.
  material.allowOverride = false;
  const normalPass = { value: false };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.normalPass = normalPass;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform bool normalPass;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      if (!gl_FrontFacing) {
        float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(luma), 0.3) * 1.25;
      }`,
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
      if (normalPass) gl_FragColor = vec4(normalize(normal) * 0.5 + 0.5, 1.0);`,
      );
  };
  // The pass is told apart by the override material the scene carries then.
  material.onBeforeRender = (_renderer, scene) => {
    normalPass.value = scene.overrideMaterial !== null;
  };
  // Nothing in the patch is per leaf, so a plant's leaves can be drawn as one.
  markBatchSafe(material);
  return { material, widths: textures.widths, normalPass };
}

/** Stem or vine along a smooth curve, thinning from `start` to `end` radius. */
export function stem(
  points: Vector3[],
  start: number,
  end: number,
  material: Material,
  segments = 16,
  radialSegments = 6,
): Mesh {
  const curve = new CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  const geometry = new TubeGeometry(curve, segments, 1, radialSegments, false);
  const position = geometry.getAttribute('position');
  const centre = new Vector3();
  const point = new Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, centre);
    const radius = start + (end - start) * u;
    for (let j = 0; j <= radialSegments; j++) {
      const index = i * (radialSegments + 1) + j;
      point.fromBufferAttribute(position, index).sub(centre).multiplyScalar(radius).add(centre);
      position.setXYZ(index, point.x, point.y, point.z);
    }
  }
  return makeMesh(geometry, material);
}

/** Pot shape, outer radii in metres; its base sits at y = 0. */
export interface PotSpec {
  height: number;
  top: number;
  bottom: number;
  /** Wall thickness at the rim. */
  wall: number;
  /** Collar round the rim, as on a classic terracotta pot. */
  collar?: { height: number; out: number };
  /** How far below the rim the soil sits. */
  soilDrop: number;
  material: Material;
  seed: number;
}

/**
 * Turned pot with a real wall thickness, a rounded lip and soil inside.
 * Returns the group and the soil's height.
 */
export function buildPot(spec: PotSpec): { group: Group; soilY: number } {
  const { height: h, top, bottom, wall, collar, soilDrop } = spec;
  const bevel = 0.004;
  const radiusAt = (y: number) => bottom + ((top - bottom) * y) / h;
  const outer: [number, number][] = [
    [0.0005, 0],
    [bottom - bevel, 0],
    [bottom - bevel * 0.3, bevel * 0.25],
    [bottom, bevel],
  ];
  let lip = top;
  if (collar) {
    const y0 = h - collar.height;
    lip = radiusAt(y0) + collar.out;
    outer.push(
      [radiusAt(y0 - 0.002), y0 - 0.002],
      [radiusAt(y0) + collar.out * 0.6, y0 - 0.0005],
      [lip, y0 + 0.002],
      [lip + 0.0005, h - 0.004],
    );
  } else {
    outer.push([radiusAt(h * 0.5), h * 0.5], [top, h - 0.004]);
  }
  const inner = lip - wall;
  outer.push(
    [lip - 0.0008, h - 0.0008],
    [lip - wall * 0.5, h],
    [inner + 0.0008, h - 0.0008],
    [inner, h - 0.004],
    [inner - 0.004, h - soilDrop - 0.01],
  );
  const pot = makeMesh(
    new LatheGeometry(
      outer.map(([r, y]) => new Vector2(r, y)),
      48,
    ),
    spec.material,
  );

  const soilY = h - soilDrop;
  // A hair wider than the tapering inner wall, so no gap shows round the edge.
  const soilRadius = inner - 0.002;
  const soil = new RingGeometry(0.0005, soilRadius, 28, 5);
  const rng = createRng(spec.seed);
  const position = soil.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const r = Math.hypot(position.getX(i), position.getY(i)) / soilRadius;
    // A slight mound, crumbs, and a little rise where soil meets the wall.
    position.setZ(i, (1 - r * r) * 0.006 + rng() * 0.003 + Math.max(0, r - 0.85) * 0.02);
  }
  soil.computeVertexNormals();
  soil.rotateX(-Math.PI / 2);
  const map = soilTexture(spec.seed);
  const soilMesh = makeMesh(
    soil,
    new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2, roughness: 1 }),
    { castShadow: false },
  );
  soilMesh.position.y = soilY;

  const group = new Group();
  group.add(pot, soilMesh);
  return { group, soilY };
}
