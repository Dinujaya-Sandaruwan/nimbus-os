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
import { glass, metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place } from '@/intro/shared/render/meshes';

import { buildWindowView } from './windowView';

const FRAME = 0.055;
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

/** Painted timber frame: outer frame, a mullion and a transom, set back in the reveal. */
function buildFrame(): Group {
  const group = new Group();
  const paint = new MeshStandardMaterial({ color: '#d9d4ca', roughness: 0.55 });
  const x = WALL - WINDOW.depth * 0.55;
  const { z, y, width, height } = WINDOW;
  const top = y + height / 2;
  const bottom = y - height / 2;

  const rail = (w: number, h: number, cy: number, cz: number) =>
    group.add(place(box(0.06, h, w, paint, { radius: 0.004 }), x, cy, cz));
  rail(width, FRAME, top - FRAME / 2, z);
  rail(width, FRAME, bottom + FRAME / 2, z);
  rail(FRAME, height, y, z - width / 2 + FRAME / 2);
  rail(FRAME, height, y, z + width / 2 - FRAME / 2);
  rail(0.04, height - 2 * FRAME, y, z);
  const transomY = bottom + height * 0.68;
  rail(width - 2 * FRAME, 0.04, transomY, z);

  const pane = makeMesh(
    new PlaneGeometry(width - 2 * FRAME, height - 2 * FRAME),
    glass('#a9b8d6', 0.05),
    {
      castShadow: false,
      receiveShadow: false,
    },
  );
  pane.rotation.y = Math.PI / 2;
  pane.position.set(x, y, z);
  group.add(pane);

  // Window handle on the right-hand sash.
  const handle = metal('#c9c6bf', 0.3);
  group.add(place(box(0.02, 0.05, 0.02, handle, { radius: 0.004 }), x + 0.04, y - 0.05, z + 0.05));
  group.add(
    place(box(0.015, 0.015, 0.08, handle, { radius: 0.005 }), x + 0.055, y - 0.07, z + 0.08),
  );
  return group;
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

  const sill = new MeshStandardMaterial({ color: '#e1ddd4', roughness: 0.45 });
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

/** Old cast-iron radiator under the window. */
function buildRadiator(): Group {
  const group = new Group();
  const paint = new MeshStandardMaterial({ color: '#cfccc4', roughness: 0.5, metalness: 0.2 });
  const fins = 14;
  const span = WINDOW.width * 0.8;
  for (let i = 0; i < fins; i++) {
    group.add(
      place(
        box(0.09, 0.5, 0.035, paint, { radius: 0.012 }),
        WALL + 0.09,
        0.38,
        WINDOW.z - span / 2 + (i + 0.5) * (span / fins),
      ),
    );
  }
  group.add(place(box(0.03, 0.03, span, paint, { radius: 0.01 }), WALL + 0.09, 0.6, WINDOW.z));
  group.add(place(box(0.03, 0.03, span, paint, { radius: 0.01 }), WALL + 0.09, 0.16, WINDOW.z));
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.012, 0.012, 0.13, 12), metal('#8a7a5a', 0.4)),
      WALL + 0.09,
      0.065,
      WINDOW.z + span / 2 + 0.03,
    ),
  );
  return group;
}

/** A small cactus on the sill. */
function buildSillPlant(): Group {
  const group = new Group();
  const sillY = WINDOW.y - WINDOW.height / 2;
  const x = WALL + 0.02;
  const z = WINDOW.z + WINDOW.width / 2 - 0.2;
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.045, 0.035, 0.08, 20), plastic('#b5643c', 0.85)),
      x,
      sillY + 0.04,
      z,
    ),
  );
  const green = new MeshStandardMaterial({ color: '#4d7a55', roughness: 0.6 });
  const body = makeMesh(new SphereGeometry(0.035, 16, 12), green);
  body.scale.set(1, 2.2, 1);
  group.add(place(body, x, sillY + 0.15, z));
  const arm = makeMesh(new SphereGeometry(0.018, 12, 10), green);
  arm.scale.set(1, 2, 1);
  group.add(place(arm, x, sillY + 0.17, z + 0.04, [0.5, 0, 0]));
  return group;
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
  group.add(
    view.group,
    buildReveal(),
    buildFrame(),
    buildCurtains(),
    buildRadiator(),
    buildSillPlant(),
  );

  // Kept clear of the sill and reveal: an area light grazing a surface
  // right next to it paints a hot line along it.
  const light = new RectAreaLight('#8ea3e0', 5, WINDOW.width - 0.2, WINDOW.height - 0.3);
  light.position.set(WALL + 0.06, WINDOW.y + 0.06, WINDOW.z);
  light.lookAt(WALL + 1, WINDOW.y - 0.3, WINDOW.z);
  group.add(light);
  return {
    group,
    daylight: allOf(
      view.daylight,
      lightBlend(
        light,
        { color: '#8ea3e0', intensity: 5 },
        { color: '#e4ecf7', intensity: 7 },
        { color: '#f4b089', intensity: 6 },
      ),
    ),
  };
}
