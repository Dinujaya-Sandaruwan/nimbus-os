import { BoxGeometry, Group, MeshBasicMaterial, PointLight } from 'three';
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
 * The lighting round the PC rather than on it, so the whole corner of the room
 * changes at the press: a strip along the desk's front, a line round the mat,
 * a bias light behind the monitor and a wash on the wall behind the tower.
 * The two lights are the only real ones; the rest are drawn glowing.
 */
export function buildDeskLights() {
  const group = new Group();
  group.name = 'desk lights';
  const edge = buildDeskEdge();
  const mat = buildMatEdge();
  // Short-reaching, so they colour the wall and desk nearby and leave the room be.
  const bias = new PointLight('#ffffff', 0, 1.5, 1.3);
  bias.position.set(MONITOR.x, MONITOR.y + 0.03, (MONITOR.z + ROOM.backZ) / 2);
  const wash = new PointLight('#ffffff', 0, 1.3, 1.3);
  wash.position.set(TOWER.x - 0.02, DESK.topY + TOWER.height + 0.05, TOWER.z - 0.1);
  group.add(edge.mesh, mat.mesh, bias, wash);
  return { group, edge, mat: mat.material, bias, wash };
}

export type DeskLights = ReturnType<typeof buildDeskLights>;
