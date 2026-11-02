import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MeshBasicMaterial,
  PlaneGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { DESK, MONITOR, ROOM, TOWER } from '@/intro/shared/layout';
import { makeMesh } from '@/intro/shared/render/meshes';
import { markLive } from '@/intro/shared/render/materials';

import { GradientStrip } from './gradientStrip';
import { MAT } from './peripheralsMat';
import { softGlow } from './softGlow';

/** Where the mat lies on the desk (see peripherals.ts). */
const MAT_AT = { x: 1.26, z: -1.63 } as const;
const EDGE_HEIGHT = 0.009;
/** How far the strip's light reaches back across the desk and down its front. */
const EDGE_GLOW_ON_TOP = 0.11;
const EDGE_GLOW_BELOW = 0.1;
/** How far the mat's line of light spreads out onto the desk and in onto the mat. */
const MAT_GLOW_OUT = 0.05;
const MAT_GLOW_IN = 0.035;
/** Columns of vertices along the desk: enough for a smooth wave and fill edge. */
const EDGE_COLUMNS = 80;
/** The mat's line of light: how wide it is, and how far in from the mat's edge. */
const MAT_LINE = 0.005;
const MAT_INSET = 0.005;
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

/** The strip's light, on the desk top behind it and on the air below it, fading away from it. */
function buildDeskEdgeGlow(): GradientStrip {
  const width = DESK.maxX - DESK.minX;
  const middle = (DESK.minX + DESK.maxX) / 2;
  const top = new PlaneGeometry(width, EDGE_GLOW_ON_TOP, EDGE_COLUMNS, 1)
    .rotateX(-Math.PI / 2)
    .translate(middle, DESK.topY + POOL_LIFT, DESK.frontZ - EDGE_GLOW_ON_TOP / 2)
    .toNonIndexed();
  const edgeY = DESK.topY - DESK.thickness / 2;
  const below = new PlaneGeometry(width, EDGE_GLOW_BELOW, EDGE_COLUMNS, 1)
    .translate(middle, edgeY - EDGE_GLOW_BELOW / 2, DESK.frontZ + 0.0016)
    .toNonIndexed();
  const geometry = mergeGeometries([top, below]);
  top.dispose();
  below.dispose();
  return new GradientStrip(
    geometry,
    (x) => (DESK.maxX - x) / width,
    (_x, y, z) => {
      if (y > DESK.topY) return 1 - (DESK.frontZ - z) / EDGE_GLOW_ON_TOP;
      return 1 - (edgeY - y) / EDGE_GLOW_BELOW;
    },
  );
}

/** The soft light either side of the mat's line: three outlines, faded out from the middle one. */
function buildMatGlow() {
  const halfW = MAT.width / 2 - MAT_INSET;
  const halfD = MAT.depth / 2 - MAT_INSET;
  const y = DESK.topY + MAT.thickness + 0.0006;
  const outlines = [-MAT_GLOW_IN, 0, MAT_GLOW_OUT];
  const brightness = [0, 1, 0];
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  const positions: number[] = [];
  const colours: number[] = [];
  for (const [o, grow] of outlines.entries()) {
    for (const [sx, sz] of corners) {
      positions.push(MAT_AT.x + sx * (halfW + grow), y, MAT_AT.z + sz * (halfD + grow));
      const level = brightness[o] ?? 0;
      colours.push(level, level, level);
    }
  }
  const index: number[] = [];
  for (let o = 0; o < outlines.length - 1; o++) {
    for (let c = 0; c < 4; c++) {
      const a = o * 4 + c;
      const b = o * 4 + ((c + 1) % 4);
      index.push(a, a + 4, b, b, a + 4, b + 4);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setIndex(index);
  const material = markLive(
    new MeshBasicMaterial({
      color: '#000000',
      vertexColors: true,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false,
    }),
  );
  const mesh = makeMesh(geometry, material, { castShadow: false, receiveShadow: false });
  mesh.renderOrder = -1;
  return { mesh, material };
}

/** A line of light round the mat, like an RGB desk mat's stitched edge. */
function buildMatEdge() {
  const material = markLive(new MeshBasicMaterial({ color: '#030304' }));
  const y = DESK.topY + MAT.thickness + 0.0004;
  const long = MAT.width - 2 * MAT.corner;
  const short = MAT.depth - 2 * MAT.corner;
  const halfW = MAT.width / 2 - MAT_INSET;
  const halfD = MAT.depth / 2 - MAT_INSET;
  const parts = [
    new BoxGeometry(long, 0.0006, MAT_LINE).translate(MAT_AT.x, y, MAT_AT.z - halfD),
    new BoxGeometry(long, 0.0006, MAT_LINE).translate(MAT_AT.x, y, MAT_AT.z + halfD),
    new BoxGeometry(MAT_LINE, 0.0006, short).translate(MAT_AT.x - halfW, y, MAT_AT.z),
    new BoxGeometry(MAT_LINE, 0.0006, short).translate(MAT_AT.x + halfW, y, MAT_AT.z),
  ];
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return {
    mesh: makeMesh(geometry, material, { castShadow: false, receiveShadow: false }),
    material,
  };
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
  const edgeGlow = buildDeskEdgeGlow();
  const mat = buildMatEdge();
  const matGlow = buildMatGlow();
  const bias = softGlow(0.95, 0.62);
  bias.mesh.position.set(MONITOR.x, MONITOR.y + 0.03, ROOM.backZ + POOL_LIFT);
  const wash = softGlow(0.72, 0.68);
  wash.mesh.position.set(TOWER.x, DESK.topY + TOWER.height * 0.75, ROOM.backZ + POOL_LIFT);
  const deskPool = softGlow(0.5, 0.42);
  deskPool.mesh.rotation.x = -Math.PI / 2;
  deskPool.mesh.position.set(TOWER.x - 0.1, DESK.topY + POOL_LIFT, TOWER.z + 0.12);
  const spill = softGlow(0.62, 0.36);
  spill.mesh.rotation.x = -Math.PI / 2;
  spill.mesh.position.set(MONITOR.x, DESK.topY + MAT.thickness + POOL_LIFT, MONITOR.z + 0.32);
  group.add(
    edge.mesh,
    edgeGlow.mesh,
    mat.mesh,
    matGlow.mesh,
    bias.mesh,
    wash.mesh,
    deskPool.mesh,
    spill.mesh,
  );
  return {
    group,
    edge,
    edgeGlow,
    mat: mat.material,
    matGlow: matGlow.material,
    bias: bias.material,
    wash: wash.material,
    deskPool: deskPool.material,
    spill: spill.material,
  };
}

export type DeskLights = ReturnType<typeof buildDeskLights>;
