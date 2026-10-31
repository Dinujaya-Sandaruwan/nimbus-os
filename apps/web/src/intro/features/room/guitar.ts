import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RingGeometry,
  Shape,
  Vector3,
} from 'three';

import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';

const BODY_DEPTH = 0.1;
/** Front face of the body; the guitar faces -z in its own space. */
const FACE = -BODY_DEPTH / 2 - 0.006;
const BRIDGE_Y = 0.13;
const NUT_Y = 0.98;

/** Half of a dreadnought outline, from the tail block (y = 0) round to the neck (y = 0.5). */
function bodyShape(): Shape {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.12, 0, 0.19, 0.04, 0.19, 0.15);
  shape.bezierCurveTo(0.19, 0.24, 0.12, 0.27, 0.12, 0.31);
  shape.bezierCurveTo(0.12, 0.35, 0.15, 0.38, 0.15, 0.43);
  shape.bezierCurveTo(0.15, 0.49, 0.09, 0.5, 0, 0.5);
  shape.bezierCurveTo(-0.09, 0.5, -0.15, 0.49, -0.15, 0.43);
  shape.bezierCurveTo(-0.15, 0.38, -0.12, 0.35, -0.12, 0.31);
  shape.bezierCurveTo(-0.12, 0.27, -0.19, 0.24, -0.19, 0.15);
  shape.bezierCurveTo(-0.19, 0.04, -0.12, 0, 0, 0);
  return shape;
}

function buildBody(): Group {
  const group = new Group();
  // Varnished spruce top and back, darker mahogany sides.
  const top = new MeshPhysicalMaterial({
    color: '#c98a4b',
    roughness: 0.45,
    clearcoat: 1,
    clearcoatRoughness: 0.15,
  });
  const sides = new MeshPhysicalMaterial({
    color: '#4a2414',
    roughness: 0.5,
    clearcoat: 1,
    clearcoatRoughness: 0.2,
  });
  const geometry = new ExtrudeGeometry(bodyShape(), {
    depth: BODY_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 24,
  });
  geometry.translate(0, 0, -BODY_DEPTH / 2);
  group.add(makeMesh(geometry, [top, sides]));

  const dark = new MeshStandardMaterial({ color: '#0d0907', roughness: 0.9 });
  const cream = plastic('#e8dcc2', 0.4);
  const hole = makeMesh(new CylinderGeometry(0.043, 0.043, 0.002, 40), dark, { castShadow: false });
  group.add(place(hole, 0, 0.35, FACE, [Math.PI / 2, 0, 0]));
  const rosette = makeMesh(new RingGeometry(0.048, 0.058, 48), cream, { castShadow: false });
  rosette.rotation.y = Math.PI;
  group.add(place(rosette, 0, 0.35, FACE - 0.0005));

  // Rosewood bridge with a bone saddle and six pins.
  const rosewood = plastic('#2b1810', 0.45);
  group.add(place(box(0.15, 0.03, 0.008, rosewood, { radius: 0.003 }), 0, BRIDGE_Y, FACE - 0.004));
  group.add(place(box(0.075, 0.003, 0.006, cream), 0, BRIDGE_Y + 0.008, FACE - 0.009));
  for (let i = 0; i < 6; i++) {
    group.add(
      place(
        makeMesh(new CylinderGeometry(0.0035, 0.0035, 0.006, 8), cream),
        -0.0275 + i * 0.011,
        BRIDGE_Y - 0.006,
        FACE - 0.009,
        [Math.PI / 2, 0, 0],
      ),
    );
  }
  // Tortoiseshell pickguard below the sound hole.
  const guard = makeMesh(
    new CylinderGeometry(0.05, 0.05, 0.001, 32, 1, false, 0, Math.PI),
    plastic('#3b1d12', 0.3),
    {
      castShadow: false,
    },
  );
  group.add(place(guard, 0.035, 0.29, FACE - 0.0008, [Math.PI / 2, 0, Math.PI]));
  return group;
}

function buildNeck(): Group {
  const group = new Group();
  const mahogany = plastic('#5a301a', 0.45);
  const rosewood = plastic('#24150d', 0.5);
  const nickel = metal('#cfcac0', 0.25);

  group.add(
    place(
      box(0.05, NUT_Y - 0.48, 0.022, mahogany, { radius: 0.008 }),
      0,
      (NUT_Y + 0.48) / 2,
      -0.03,
    ),
  );
  group.add(place(box(0.05, 0.62, 0.006, rosewood, { radius: 0.002 }), 0, 0.68, -0.044));
  // Frets close up towards the body: each one is 1/17.8 of the remaining length nearer.
  let y = NUT_Y;
  for (let fret = 0; fret < 14; fret++) {
    y -= (y - BRIDGE_Y) / 17.8;
    group.add(place(box(0.05, 0.0022, 0.0025, nickel), 0, y, -0.048));
  }
  group.add(place(box(0.05, 0.004, 0.006, plastic('#e8dcc2', 0.4)), 0, NUT_Y, -0.046));

  // Headstock tipped back from the neck, with three tuners a side.
  const head = new Group();
  head.add(place(box(0.08, 0.18, 0.016, rosewood, { radius: 0.01 }), 0, 0.09, 0));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const py = 0.04 + i * 0.05;
      head.add(
        place(
          makeMesh(new CylinderGeometry(0.004, 0.004, 0.02, 10), nickel),
          side * 0.022,
          py,
          -0.016,
          [Math.PI / 2, 0, 0],
        ),
      );
      head.add(
        place(
          makeMesh(new CylinderGeometry(0.003, 0.003, 0.03, 8), nickel),
          side * 0.052,
          py,
          0.012,
          [0, 0, Math.PI / 2],
        ),
      );
      head.add(place(box(0.006, 0.016, 0.012, nickel, { radius: 0.003 }), side * 0.07, py, 0.012));
    }
  }
  head.position.set(0, NUT_Y + 0.004, -0.03);
  head.rotation.x = 0.22;
  group.add(head);

  // Strings, fanning slightly from the nut to the bridge.
  const string = metal('#d8d3c8', 0.2);
  for (let i = 0; i < 6; i++) {
    const nut = new Vector3(-0.02 + i * 0.008, NUT_Y, -0.05);
    const saddle = new Vector3(-0.0275 + i * 0.011, BRIDGE_Y + 0.009, FACE - 0.012);
    group.add(rod(nut, saddle, 0.0005 + (5 - i) * 0.0001, string));
  }
  return group;
}

/** Folding floor stand: a tripod, two padded arms for the body and a yoke for the neck. */
function buildStand(): Group {
  const group = new Group();
  const steel = metal('#151518', 0.45);
  const foam = new MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.95 });
  const hub = new Vector3(0, 0.16, 0.08);
  for (const foot of [
    new Vector3(-0.18, 0, -0.1),
    new Vector3(0.18, 0, -0.1),
    new Vector3(0, 0, 0.3),
  ]) {
    group.add(rod(hub, foot, 0.006, steel));
    group.add(place(box(0.03, 0.012, 0.03, foam, { radius: 0.005 }), foot.x, 0.006, foot.z));
  }
  const yoke = new Vector3(0, 0.74, 0.09);
  group.add(rod(hub, yoke, 0.008, steel));
  for (const side of [-1, 1]) {
    const tip = new Vector3(side * 0.11, 0.07, -0.1);
    group.add(rod(hub, tip, 0.006, steel));
    group.add(place(box(0.03, 0.024, 0.06, foam, { radius: 0.01 }), tip.x, tip.y + 0.01, tip.z));
    group.add(rod(yoke, yoke.clone().add(new Vector3(side * 0.035, 0.04, -0.02)), 0.005, steel));
  }
  return group;
}

/** Acoustic guitar on a stand, leaning back into the neck yoke. */
export function buildGuitar(): Group {
  const guitar = new Group();
  guitar.add(buildBody(), buildNeck());
  // Tail resting in the arms, neck back against the yoke.
  guitar.position.set(0, 0.075, -0.06);
  guitar.rotation.x = 0.2;

  const group = new Group();
  group.add(buildStand(), guitar);
  return group;
}
