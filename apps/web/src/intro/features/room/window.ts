import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  RectAreaLight,
  SphereGeometry,
} from 'three';

import { ROOM, WINDOW } from '@/intro/shared/layout';
import { allOf, type Daylight, lightBlend } from '@/intro/shared/render/daylight';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import { buildSnakePlant } from './plants';
import { buildRadiator } from './radiator';
import { buildWindowFrame } from './windowFrame';
import { buildWindowView } from './windowView';

/** Wall face of the window; x grows into the room. */
const WALL = ROOM.minX;

/** Window opening in the left wall's own 2D space (u = -z, v = y), for the shell's hole. */
export function windowHole() {
  return {
    u0: -(WINDOW.z + WINDOW.width / 2),
    u1: -(WINDOW.z - WINDOW.width / 2),
    v0: WINDOW.y - WINDOW.height / 2,
    v1: WINDOW.y + WINDOW.height / 2,
  };
}

/** The depth of the wall around the opening, and the sill inside. */
function buildReveal(): Group {
  const group = new Group();
  const plaster = new MeshStandardMaterial({ color: '#c8c2b6', roughness: 0.95 });
  const { z, y, width, height, depth } = WINDOW;
  const x = WALL - depth / 2;
  group.add(place(box(depth, 0.02, width, plaster), x, y + height / 2 + 0.01, z));
  group.add(place(box(depth, 0.02, width, plaster), x, y - height / 2 - 0.01, z));
  group.add(place(box(depth, height, 0.02, plaster), x, y, z - width / 2 - 0.01));
  group.add(place(box(depth, height, 0.02, plaster), x, y, z + width / 2 + 0.01));

  // Painted MDF, a step below the frame's white and satin rather than glossy,
  // so the daylight pouring over it doesn't burn out to a flat white bar.
  const sill = new MeshStandardMaterial({ color: '#c9c4ba', roughness: 0.68 });
  group.add(
    place(
      box(depth * 0.55 + 0.08, 0.03, width + 0.14, sill, { radius: 0.005 }),
      WALL - (depth * 0.55) / 2 + 0.04,
      y - height / 2 - 0.015,
      z,
    ),
  );
  return group;
}

/** Curtain pulled to one side: a cloth with soft folds hanging from the rod. */
function curtain(width: number, height: number, material: MeshStandardMaterial) {
  const geometry = new PlaneGeometry(width, height, 48, 1);
  const position = geometry.attributes.position;
  if (position) {
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i) / width + 0.5;
      position.setZ(i, Math.sin(u * Math.PI * 9) * 0.03 + Math.sin(u * Math.PI * 3.3) * 0.015);
    }
    geometry.computeVertexNormals();
  }
  // Casts, so the sun through the window catches the folds.
  const mesh = makeMesh(geometry, material);
  mesh.rotation.y = Math.PI / 2;
  return mesh;
}

function buildCurtains(): Group {
  const group = new Group();
  const { z, width } = WINDOW;
  const rodY = WINDOW.y + WINDOW.height / 2 + 0.17;
  const rodX = WALL + 0.11;
  const steel = metal('#2a2b30', 0.4);
  const rodLength = width + 1.1;
  group.add(
    place(makeMesh(new CylinderGeometry(0.011, 0.011, rodLength, 16), steel), rodX, rodY, z, [
      Math.PI / 2,
      0,
      0,
    ]),
  );
  for (const end of [-1, 1]) {
    group.add(
      place(
        makeMesh(new SphereGeometry(0.022, 16, 12), steel),
        rodX,
        rodY,
        z + (end * rodLength) / 2,
      ),
    );
    group.add(
      place(box(0.11, 0.02, 0.02, steel), WALL + 0.055, rodY, z + end * (rodLength / 2 - 0.12)),
    );
  }

  const cloth = new MeshStandardMaterial({ color: '#3c4a5e', roughness: 0.95, side: DoubleSide });
  const drop = rodY - 0.02;
  for (const [cz, w] of [
    [z - width / 2 - 0.12, 0.5],
    [z + width / 2 + 0.12, 0.5],
  ] as const) {
    const mesh = curtain(w, drop, cloth);
    mesh.position.set(rodX, drop / 2 + 0.02, cz);
    group.add(mesh);
  }
  return group;
}

/** A snake plant in a terracotta pot on the sill. */
function buildSillPlant(): Group {
  const sillY = WINDOW.y - WINDOW.height / 2;
  return place(buildSnakePlant(), WALL + 0.02, sillY, WINDOW.z + WINDOW.width / 2 - 0.2);
}

/**
 * Window in the left wall looking out on the city. The glass lets soft sky
 * light into the room: faint and cool at night, bright by day. The sun and
 * moon themselves are in the room lighting.
 */
export function buildWindow(): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'window';
  const view = buildWindowView();
  const frame = buildWindowFrame();
  group.add(
    view.group,
    buildReveal(),
    frame.group,
    buildCurtains(),
    buildRadiator(WALL, WINDOW.z, WINDOW.width * 0.8),
    buildSillPlant(),
  );

  // Sky light through the glass. It sits just outside the frame, not in the
  // room: an area light shines from both faces, so one hung in front of the
  // window lit the sashes and handles from behind it and burned them white.
  const light = new RectAreaLight('#8ea3e0', 5, WINDOW.width - 0.2, WINDOW.height - 0.3);
  light.position.set(WALL - WINDOW.depth * 2, WINDOW.y + 0.06, WINDOW.z);
  light.lookAt(WALL + 1, WINDOW.y - 0.3, WINDOW.z);
  group.add(light);
  return {
    group,
    daylight: allOf(
      view.daylight,
      frame.daylight,
      lightBlend(
        light,
        { color: '#8ea3e0', intensity: 5 },
        { color: '#e8eef8', intensity: 15 },
        { color: '#c8b8dc', intensity: 9 },
      ),
    ),
  };
}
