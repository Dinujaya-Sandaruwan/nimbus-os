import {
  AdditiveBlending,
  BoxGeometry,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  RingGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { DESK, MONITOR, ROOM, TOWER } from '@/intro/shared/layout';
import { makeMesh } from '@/intro/shared/render/meshes';
import { markLive } from '@/intro/shared/render/materials';

import { GradientStrip } from './gradientStrip';
import { MAT } from './peripheralsMat';

/** Where the mat lies on the desk (see peripherals.ts). */
const MAT_AT = { x: 1.26, z: -1.63 } as const;
const EDGE_HEIGHT = 0.006;
/** Columns of vertices along the desk: enough for a smooth wave and fill edge. */
const EDGE_COLUMNS = 80;
/** Rings and spokes of a pool of light: enough for its edge to read as a smooth falloff. */
const POOL_RINGS = 16;
const POOL_SPOKES = 48;
/** Clear of the surface a pool lies on, so it doesn't fight with it. */
const POOL_LIFT = 0.0012;

/** The strip along the front of the desk, filling from the tower's end out across it. */
function buildDeskEdge(): GradientStrip {
  const width = DESK.maxX - DESK.minX;
  const geometry = new BoxGeometry(width, EDGE_HEIGHT, 0.0012, EDGE_COLUMNS, 1, 1)
    .toNonIndexed()
    .translate((DESK.minX + DESK.maxX) / 2, DESK.topY - DESK.thickness / 2, DESK.frontZ + 0.0008);
  return new GradientStrip(geometry, (x) => (DESK.maxX - x) / width);
}

/** A thin line of light round the mat, like an RGB desk mat's stitched edge. */
function buildMatEdge() {
  const material = markLive(new MeshBasicMaterial({ color: '#030304' }));
  const y = DESK.topY + MAT.thickness + 0.0004;
  const inset = 0.004;
  const long = MAT.width - 2 * MAT.corner;
  const short = MAT.depth - 2 * MAT.corner;
  const halfW = MAT.width / 2 - inset;
  const halfD = MAT.depth / 2 - inset;
  const parts = [
    new BoxGeometry(long, 0.0006, 0.0024).translate(MAT_AT.x, y, MAT_AT.z - halfD),
    new BoxGeometry(long, 0.0006, 0.0024).translate(MAT_AT.x, y, MAT_AT.z + halfD),
    new BoxGeometry(0.0024, 0.0006, short).translate(MAT_AT.x - halfW, y, MAT_AT.z),
    new BoxGeometry(0.0024, 0.0006, short).translate(MAT_AT.x + halfW, y, MAT_AT.z),
  ];
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return {
    mesh: makeMesh(geometry, material, { castShadow: false, receiveShadow: false }),
    material,
  };
}

/**
 * A soft pool of light on a flat surface, brightest in the middle and fading
 * to nothing at its rim. It is added to whatever is drawn behind it and hidden
 * by anything in front. It starts black rather than hidden, so its program is
 * in use from the first frame and the press costs nothing to draw.
 */
function buildPool(radiusX: number, radiusY: number) {
  const geometry = new RingGeometry(0, 1, POOL_SPOKES, POOL_RINGS);
  const position = geometry.getAttribute('position');
  const colours = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const r2 = position.getX(i) ** 2 + position.getY(i) ** 2;
    const falloff = Math.max(0, 1 - r2) ** 2;
    colours.fill(falloff, i * 3, i * 3 + 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.scale(radiusX, radiusY, 1);
  const material = markLive(
    new MeshBasicMaterial({
      color: '#000000',
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  const mesh = makeMesh(geometry, material, { castShadow: false, receiveShadow: false });
  // First of the see-through things, so glass in front draws over it.
  mesh.renderOrder = -1;
  return { mesh, material };
}

/**
 * The lighting round the PC rather than on it, so the whole corner of the room
 * changes at the press: a strip along the desk's front, a line round the mat,
 * and pools of light on the wall behind the monitor and tower, on the desk by
 * the tower and under the screen. The pools are drawn, not lit: a real light
 * coming on changes the shader every material in the room is drawn with, and
 * on a first visit the GPU takes seconds to build those shaders.
 */
export function buildDeskLights() {
  const group = new Group();
  group.name = 'desk lights';
  const edge = buildDeskEdge();
  const mat = buildMatEdge();
  const bias = buildPool(0.95, 0.62);
  bias.mesh.position.set(MONITOR.x, MONITOR.y + 0.03, ROOM.backZ + POOL_LIFT);
  const wash = buildPool(0.72, 0.68);
  wash.mesh.position.set(TOWER.x, DESK.topY + TOWER.height * 0.75, ROOM.backZ + POOL_LIFT);
  const deskPool = buildPool(0.5, 0.42);
  deskPool.mesh.rotation.x = -Math.PI / 2;
  deskPool.mesh.position.set(TOWER.x - 0.1, DESK.topY + POOL_LIFT, TOWER.z + 0.12);
  const spill = buildPool(0.62, 0.36);
  spill.mesh.rotation.x = -Math.PI / 2;
  spill.mesh.position.set(MONITOR.x, DESK.topY + MAT.thickness + POOL_LIFT, MONITOR.z + 0.32);
  group.add(edge.mesh, mat.mesh, bias.mesh, wash.mesh, deskPool.mesh, spill.mesh);
  return {
    group,
    edge,
    mat: mat.material,
    bias: bias.material,
    wash: wash.material,
    deskPool: deskPool.material,
    spill: spill.material,
  };
}

export type DeskLights = ReturnType<typeof buildDeskLights>;
