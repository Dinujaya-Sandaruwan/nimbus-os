import {
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Path,
  RingGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Vector3,
} from 'three';

import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place, rod, tube } from '@/intro/shared/render/meshes';

import { rosetteTexture, soundHoleTexture, spruceTexture, tortoiseTexture } from './guitarTextures';

const BODY_DEPTH = 0.1;
/** Front of the body's bevelled cap; the guitar faces -z in its own space. */
const FACE = -BODY_DEPTH / 2 - 0.006;
/** Thickness of the soundboard laid over the cap. */
const PLATE = 0.003;
/** The playing surface: front of the soundboard. */
const TOP = FACE - PLATE;
const BRIDGE_Y = 0.13;
const NUT_Y = 0.98;
const HOLE_Y = 0.35;
const HOLE_R = 0.043;
const ROSETTE_IN = 0.049;
const ROSETTE_OUT = 0.06;
/** End of the fretboard, just clear of the sound hole. */
const BOARD_END = HOLE_Y + HOLE_R + 0.012;
/** How far the neck stands proud of the top, so the fretboard sits on it. */
const NECK_LIFT = -0.018;
/** Flat pieces laid on a surface: drawn over it without fighting for depth. */
const DECAL = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } as const;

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
  // Varnished, bookmatched spruce top (and back), darker mahogany sides.
  const top = new MeshPhysicalMaterial({
    map: spruceTexture(),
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

  // The soundboard: a thin plate over the body's front with the sound hole
  // cut clean through it. Its edge shows as the cream binding round the
  // body and as the pale end grain of the spruce round the hole.
  const board = bodyShape();
  const hole = new Path();
  hole.absarc(0, HOLE_Y, HOLE_R, 0, Math.PI * 2, true);
  board.holes.push(hole);
  const plate = new ExtrudeGeometry(board, {
    depth: PLATE,
    bevelEnabled: false,
    curveSegments: 24,
  });
  plate.translate(0, 0, TOP);
  group.add(makeMesh(plate, [top, plastic('#e3cfa8', 0.4)]));

  // Inside the hole: the dark body, its braces and label faintly lit.
  const inside = new MeshStandardMaterial({
    map: soundHoleTexture(),
    roughness: 0.95,
    envMapIntensity: 0.2,
    ...DECAL,
  });
  const depth = makeMesh(new CircleGeometry(HOLE_R + 0.0003, 64).rotateY(Math.PI), inside, {
    castShadow: false,
  });
  group.add(place(depth, 0, HOLE_Y, FACE - 0.0002));

  // Purfling and herringbone rosette inlaid round it, flush with the top.
  const rosette = makeMesh(
    new RingGeometry(ROSETTE_IN, ROSETTE_OUT, 96).rotateY(Math.PI),
    new MeshPhysicalMaterial({
      map: rosetteTexture(ROSETTE_IN, ROSETTE_OUT),
      roughness: 0.45,
      clearcoat: 1,
      clearcoatRoughness: 0.15,
      ...DECAL,
    }),
    { castShadow: false },
  );
  group.add(place(rosette, 0, HOLE_Y, TOP - 0.0002));

  // Rosewood bridge with a bone saddle and six pins.
  const cream = plastic('#e8dcc2', 0.4);
  const rosewood = plastic('#2b1810', 0.45);
  group.add(place(box(0.15, 0.03, 0.008, rosewood, { radius: 0.003 }), 0, BRIDGE_Y, TOP - 0.004));
  group.add(place(box(0.075, 0.003, 0.006, cream), 0, BRIDGE_Y + 0.008, TOP - 0.009));
  for (let i = 0; i < 6; i++) {
    group.add(
      place(
        makeMesh(new CylinderGeometry(0.0035, 0.0035, 0.006, 8), cream),
        -0.0275 + i * 0.011,
        BRIDGE_Y - 0.006,
        TOP - 0.009,
        [Math.PI / 2, 0, 0],
      ),
    );
  }

  // Tortoiseshell pickguard on the treble side, its inner edge following
  // the rosette round from two o'clock to the bottom of the hole.
  const guard = makeMesh(
    new ShapeGeometry(pickguardShape(), 24).rotateY(Math.PI),
    new MeshPhysicalMaterial({
      map: tortoiseTexture(),
      roughness: 0.3,
      clearcoat: 0.6,
      ...DECAL,
    }),
    { castShadow: false },
  );
  group.add(place(guard, 0, 0, TOP - 0.0004));
  return group;
}

/**
 * Teardrop pickguard, drawn on the +x side; the mesh is turned to face
 * the front, which puts it on the treble (-x) side below the high strings.
 */
function pickguardShape(): Shape {
  const shape = new Shape();
  const r = ROSETTE_OUT + 0.002;
  const start = (35 * Math.PI) / 180;
  const end = (-100 * Math.PI) / 180;
  shape.absarc(0, HOLE_Y, r, start, end, true);
  // Down and round the broad foot, then up the outside to the tip.
  shape.bezierCurveTo(-0.012, HOLE_Y - 0.095, 0.015, HOLE_Y - 0.128, 0.045, HOLE_Y - 0.125);
  shape.bezierCurveTo(0.075, HOLE_Y - 0.122, 0.09, HOLE_Y - 0.09, 0.086, HOLE_Y - 0.055);
  shape.bezierCurveTo(
    0.082,
    HOLE_Y - 0.02,
    0.07,
    HOLE_Y + 0.02,
    Math.cos(start) * r,
    HOLE_Y + Math.sin(start) * r,
  );
  return shape;
}

function buildNeck(): Group {
  const group = new Group();
  const mahogany = plastic('#5a301a', 0.45);
  const rosewood = plastic('#24150d', 0.5);
  const nickel = metal('#cfcac0', 0.25);

  group.add(
    place(
      box(0.05, NUT_Y - 0.49, 0.022, mahogany, { radius: 0.008 }),
      0,
      (NUT_Y + 0.49) / 2,
      -0.03 + NECK_LIFT,
    ),
  );
  // The fretboard runs on over the body, lying on the top, and stops short
  // of the sound hole.
  const boardTop = 0.99;
  group.add(
    place(
      box(0.05, boardTop - BOARD_END, 0.006, rosewood, { radius: 0.002 }),
      0,
      (boardTop + BOARD_END) / 2,
      -0.044 + NECK_LIFT,
    ),
  );
  // Frets close up towards the body: each one is 1/17.8 of the remaining
  // length nearer. Nineteen fit; the last five sit over the body.
  const pearl = plastic('#ece6da', 0.35);
  const markers = new Set([3, 5, 7, 9, 12, 15, 17]);
  let y = NUT_Y;
  for (let fret = 1; fret <= 19; fret++) {
    const previous = y;
    y -= (y - BRIDGE_Y) / 17.8;
    group.add(place(box(0.05, 0.0022, 0.0025, nickel), 0, y, -0.048 + NECK_LIFT));
    if (!markers.has(fret)) continue;
    const mid = (previous + y) / 2;
    for (const x of fret === 12 ? [-0.012, 0.012] : [0]) {
      group.add(
        place(
          makeMesh(new CylinderGeometry(0.0028, 0.0028, 0.0006, 16), pearl, { castShadow: false }),
          x,
          mid,
          -0.047 + NECK_LIFT,
          [Math.PI / 2, 0, 0],
        ),
      );
    }
  }
  group.add(place(box(0.05, 0.004, 0.006, plastic('#e8dcc2', 0.4)), 0, NUT_Y, -0.046 + NECK_LIFT));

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
  head.position.set(0, NUT_Y + 0.004, -0.03 + NECK_LIFT);
  head.rotation.x = 0.22;
  group.add(head);

  // Strings, fanning slightly from the nut to the bridge: the thin treble
  // strings on the -x side, over the pickguard, as on a right-handed guitar.
  const string = metal('#d8d3c8', 0.2);
  for (let i = 0; i < 6; i++) {
    const nut = new Vector3(-0.02 + i * 0.008, NUT_Y, -0.05 + NECK_LIFT);
    const saddle = new Vector3(-0.0275 + i * 0.011, BRIDGE_Y + 0.009, TOP - 0.012);
    group.add(rod(nut, saddle, 0.0005 + i * 0.0001, string));
  }
  return group;
}

/** Height of the neck yoke's cradle, and how far back the neck sits there (stand space). */
const YOKE = { y: 0.725, z: 0.034 };

/**
 * Folding floor stand: a tripod, two padded arms for the body, and a post
 * that climbs behind the body, clears its upper bout and bends forward into
 * a foam-sleeved U yoke cradling the back of the neck.
 */
function buildStand(): Group {
  const group = new Group();
  const steel = metal('#151518', 0.45);
  const foam = new MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.95 });
  const hub = new Vector3(0, 0.16, 0.06);
  for (const foot of [
    new Vector3(-0.18, 0, -0.1),
    new Vector3(0.18, 0, -0.1),
    new Vector3(0, 0, 0.3),
  ]) {
    group.add(rod(hub, foot, 0.006, steel));
    group.add(place(box(0.03, 0.012, 0.03, foam, { radius: 0.005 }), foot.x, 0.006, foot.z));
  }
  for (const side of [-1, 1]) {
    const tip = new Vector3(side * 0.11, 0.07, -0.1);
    group.add(rod(hub, tip, 0.006, steel));
    group.add(place(box(0.03, 0.024, 0.06, foam, { radius: 0.01 }), tip.x, tip.y + 0.01, tip.z));
  }

  // The post, leaning back with the guitar and bending forward at the top.
  const back = YOKE.z + 0.012;
  group.add(
    tube(
      [
        hub,
        new Vector3(0, 0.4, 0.1),
        new Vector3(0, 0.6, 0.13),
        new Vector3(0, 0.68, 0.105),
        new Vector3(0, YOKE.y - 0.008, back + 0.012),
        new Vector3(0, YOKE.y, back),
      ],
      0.008,
      steel,
      { segments: 40 },
    ),
  );
  // The U yoke: a crossbar behind the neck and an arm up each side of it,
  // sleeved in foam, with rubber caps on the tips.
  const arm = 0.034;
  group.add(
    tube(
      [
        new Vector3(-arm, YOKE.y + 0.03, YOKE.z - 0.035),
        new Vector3(-arm, YOKE.y + 0.006, YOKE.z - 0.006),
        new Vector3(-arm + 0.012, YOKE.y, back),
        new Vector3(arm - 0.012, YOKE.y, back),
        new Vector3(arm, YOKE.y + 0.006, YOKE.z - 0.006),
        new Vector3(arm, YOKE.y + 0.03, YOKE.z - 0.035),
      ],
      0.0075,
      foam,
      { segments: 40, radialSegments: 10 },
    ),
  );
  for (const side of [-1, 1]) {
    const cap = makeMesh(new SphereGeometry(0.0085, 12, 8), foam, { castShadow: false });
    group.add(place(cap, side * arm, YOKE.y + 0.03, YOKE.z - 0.035));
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
