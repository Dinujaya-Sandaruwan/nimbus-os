import {
  CylinderGeometry,
  Group,
  type Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM } from '@/intro/shared/layout';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

/** Half the width and height of an over-ear cup, which is oval like an ear. */
const CUP = { halfWidth: 0.036, halfHeight: 0.047, depth: 0.024 };
/** Distance from the middle of the headband to each cup's centre. */
const CUP_X = 0.09;
/** Name of the point at the end of the plug's strain relief, where the cable leaves the cup. */
const JACK = 'headphone-jack';
const CABLE_RADIUS = 0.0021;

interface Finishes {
  shell: MeshStandardMaterial;
  trim: MeshStandardMaterial;
  leather: MeshPhysicalMaterial;
  thread: MeshStandardMaterial;
}

/** A row of stitches: short dashes of thread, as an alpha map tiled round a seam. */
function stitchTexture() {
  const { canvas, ctx } = createCanvas(256, 8);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) ctx.fillRect(i * 64 + 10, 0, 40, 8);
  return canvasTexture(canvas, { color: false, repeat: [50, 1] });
}

/** Braided fabric sleeve: two sets of strands crossing on the diagonal. */
function braidTexture() {
  const { canvas, ctx } = createCanvas(64, 64);
  ctx.fillStyle = '#121214';
  ctx.fillRect(0, 0, 64, 64);
  ctx.lineWidth = 5;
  for (const [dir, tone] of [
    [1, '#2b2b30'],
    [-1, '#222226'],
  ] as const) {
    ctx.strokeStyle = tone;
    for (let i = -64; i <= 128; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, dir > 0 ? 0 : 64);
      ctx.lineTo(i + 64, dir > 0 ? 64 : 0);
      ctx.stroke();
    }
  }
  return canvasTexture(canvas, { repeat: [1, 1] });
}

/** An oval cylinder along z: the side wall of a cup. */
function ovalWall(depth: number, scale = 1) {
  const geometry = new CylinderGeometry(1, 1, depth, 48).rotateX(Math.PI / 2);
  geometry.scale(CUP.halfWidth * scale, CUP.halfHeight * scale, 1);
  return geometry;
}

/** An oval ring along z, used for the ear cushion and the trim round the cup. */
function ovalRing(tube: number, scaleXY: number, scaleZ: number) {
  const geometry = new TorusGeometry(1, tube, 16, 56);
  geometry.scale(CUP.halfWidth * scaleXY, CUP.halfHeight * scaleXY, scaleZ);
  return geometry;
}

/**
 * One ear cup, built facing along z: the cushion faces -z, the domed back
 * plate +z. The left cup has the cable plugged into it.
 */
function earCup(side: -1 | 1, { shell, trim, leather, thread }: Finishes) {
  const cup = new Group();
  cup.add(makeMesh(ovalWall(CUP.depth), shell));
  // Domed back plate, soft-touch, with a thin satin ring round it.
  const dome = makeMesh(new SphereGeometry(1, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), shell);
  dome.rotation.x = Math.PI / 2;
  // Scaled before it is turned: y is the dome's depth, z becomes its height.
  dome.scale.set(CUP.halfWidth * 0.98, 0.008, CUP.halfHeight * 0.98);
  dome.position.z = CUP.depth / 2;
  cup.add(dome);
  cup.add(place(makeMesh(ovalRing(0.04, 0.99, 0.04), trim), 0, 0, CUP.depth / 2));

  // Protein-leather cushion, fat and slightly squashed, and the cloth over the driver.
  const cushion = makeMesh(ovalRing(0.3, 0.83, 0.03), leather);
  cushion.position.z = -CUP.depth / 2 - 0.007;
  cup.add(cushion);
  // The seam where the face of the cushion is sewn to its side wall, a
  // little round from the face: a fine crease with a row of stitches in it.
  const seamAngle = -0.8;
  const seamRadius = 1 + 0.3 * Math.cos(seamAngle);
  const seamZ = cushion.position.z + 0.3 * Math.sin(seamAngle) * 0.03;
  const crease = makeMesh(
    new TorusGeometry(seamRadius, 0.012, 4, 160).scale(
      CUP.halfWidth * 0.83,
      CUP.halfHeight * 0.83,
      0.03,
    ),
    new MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.9 }),
    { castShadow: false },
  );
  crease.position.z = seamZ;
  cup.add(crease);
  const stitches = makeMesh(
    new TorusGeometry(seamRadius + 0.006, 0.014, 4, 200).scale(
      CUP.halfWidth * 0.83,
      CUP.halfHeight * 0.83,
      0.03,
    ),
    thread,
    { castShadow: false },
  );
  stitches.position.z = seamZ - 0.0002;
  cup.add(stitches);
  const cloth = makeMesh(
    ovalWall(0.001, 0.62),
    new MeshStandardMaterial({ color: '#2a2b30', roughness: 0.95 }),
    { castShadow: false },
  );
  cloth.position.z = -CUP.depth / 2 - 0.002;
  cup.add(cloth);

  // The right cup carries the power and noise-cancelling buttons and a USB-C port.
  if (side === 1) {
    for (const [i, length] of [0.012, 0.008].entries()) {
      const angle = -0.35 - i * 0.32;
      cup.add(
        place(
          box(0.003, length, 0.006, shell, { radius: 0.0012, castShadow: false }),
          Math.cos(angle) * (CUP.halfWidth + 0.0006),
          Math.sin(angle) * (CUP.halfHeight + 0.0006),
          -0.002,
          [0, 0, angle],
        ),
      );
    }
    cup.add(
      place(
        box(0.0035, 0.009, 0.0032, new MeshStandardMaterial({ color: '#08080a' }), {
          radius: 0.0012,
          castShadow: false,
        }),
        0,
        -CUP.halfHeight - 0.0002,
        0,
        [0, 0, Math.PI / 2],
      ),
    );
  } else {
    // The left cup takes the cable: a 3.5 mm plug pushed into its socket, a
    // satin collar, the moulded plug body and a tapering strain relief.
    const plug = new MeshStandardMaterial({ color: '#141417', roughness: 0.55 });
    const bottom = -CUP.halfHeight;
    cup.add(
      place(
        makeMesh(new CylinderGeometry(0.0038, 0.0038, 0.0016, 24), trim, { castShadow: false }),
        0,
        bottom - 0.0006,
        0,
      ),
    );
    cup.add(
      place(makeMesh(new CylinderGeometry(0.0034, 0.0031, 0.015, 24), plug), 0, bottom - 0.0089, 0),
    );
    cup.add(
      place(makeMesh(new CylinderGeometry(0.0027, 0.0019, 0.012, 16), plug), 0, bottom - 0.0225, 0),
    );
    const jack = new Object3D();
    jack.name = JACK;
    jack.position.y = bottom - 0.028;
    cup.add(jack);
  }

  // Yoke: a thin arm round the top of the cup, pivoting on its sides.
  const yoke = makeMesh(new TorusGeometry(1, 0.06, 8, 40, Math.PI), trim);
  yoke.scale.set(CUP.halfWidth + 0.005, CUP.halfHeight + 0.005, 0.05);
  cup.add(yoke);
  for (const x of [-1, 1]) {
    cup.add(
      place(
        makeMesh(new CylinderGeometry(0.0035, 0.0035, 0.004, 16).rotateZ(Math.PI / 2), trim, {
          castShadow: false,
        }),
        x * (CUP.halfWidth + 0.003),
        0,
        0,
      ),
    );
  }
  return cup;
}

/** Height of the inside of the band's cushion at its apex, above the headphones' origin. */
const BAND_INNER_TOP = 0.1066;

/**
 * How each cup hangs on the stand, left then right: turned on the yoke's
 * swivel, tipped on its pins and leaning in on the band's spring, never
 * quite square to each other.
 */
const HANG = [
  { swivel: 0.26, pins: 0.16, lean: 0.035 },
  { swivel: -0.11, pins: 0.07, lean: 0.02 },
];

/**
 * The leather cushion under the band: a flat, padded tube along the arch,
 * each end closed by a rounded cap of leather sewn on with a ring of
 * stitches, and a stitched welt down both long edges.
 */
function bandCushion({ leather, thread }: Finishes): Group {
  const group = new Group();
  const radius = CUP_X - 0.009;
  const tube = 0.0055;
  const flat = 2.5;
  const start = Math.PI * 0.11;
  const arc = Math.PI * 0.78;
  const pad = makeMesh(new TorusGeometry(radius, tube, 20, 72, arc), leather);
  pad.rotation.z = start;
  pad.scale.z = flat;
  group.add(pad);

  // Thread with its dashes spaced for each seam's length: about 2.5 mm a stitch.
  const sewn = (repeat: number) => {
    const material = thread.clone();
    const map = thread.alphaMap?.clone();
    if (map) {
      map.repeat.set(repeat, 1);
      map.needsUpdate = true;
      material.alphaMap = map;
    }
    return material;
  };
  const welt = sewn(Math.round((radius * arc) / 0.01));
  for (const side of [-1, 1]) {
    const edge = makeMesh(new TorusGeometry(radius, 0.00055, 4, 72, arc), welt, {
      castShadow: false,
    });
    edge.rotation.z = start;
    edge.position.z = side * (tube * flat - 0.0004);
    group.add(edge);
  }

  const cap = new SphereGeometry(tube, 24, 16).scale(1, 1, flat);
  const ring = new TorusGeometry(tube * 1.03, 0.00055, 4, 48)
    .rotateX(Math.PI / 2)
    .scale(1, 1, flat);
  const ringThread = sewn(Math.round((2 * Math.PI * tube * 1.8) / 0.01));
  for (const angle of [start, start + arc]) {
    // A rounded end, pushed a little past the cut so it reads as a sewn-on cap.
    const inward = angle === start ? 1 : -1;
    const end = makeMesh(cap, leather, { castShadow: false });
    const along = angle - inward * 0.012;
    end.position.set(Math.cos(along) * radius, Math.sin(along) * radius, 0);
    end.scale.set(1, 1.25, 1);
    end.rotation.z = along;
    group.add(end);
    // The seam where the cap meets the cushion, a few millimetres back from the tip.
    const seam = makeMesh(ring, ringThread, { castShadow: false });
    const at = angle + inward * 0.02;
    seam.position.set(Math.cos(at) * radius, Math.sin(at) * radius, 0);
    seam.rotation.z = at;
    group.add(seam);
  }
  return group;
}

/** Closed-back over-ear headphones hanging on a stand: cushions facing each other. */
function headphones(): Group {
  const group = new Group();
  const finishes: Finishes = {
    shell: new MeshStandardMaterial({ color: '#1d1e22', roughness: 0.62 }),
    trim: metal('#8a8e96', 0.38),
    // Protein leather: matte, with the soft sheen of a fine grain at grazing angles.
    leather: new MeshPhysicalMaterial({
      color: '#18181b',
      roughness: 0.74,
      sheen: 0.6,
      sheenRoughness: 0.55,
      sheenColor: '#55565d',
    }),
    thread: new MeshStandardMaterial({
      color: '#47474d',
      roughness: 0.9,
      alphaMap: stitchTexture(),
      alphaTest: 0.5,
    }),
  };
  const { shell, trim } = finishes;

  const cupY = -0.04;
  for (const side of [-1, 1] as const) {
    const top = cupY + CUP.halfHeight + 0.006;
    const hang = HANG[side < 0 ? 0 : 1] ?? { swivel: 0, pins: 0, lean: 0 };
    // The cup swings from the top of its yoke.
    const hanger = new Group();
    hanger.position.set(side * CUP_X, top - 0.001, 0);
    hanger.rotation.set(0, hang.swivel, -side * hang.lean);
    const cup = earCup(side, finishes);
    // Turn the cup so its cushion faces the other one, then tip it on the yoke's pins.
    cup.rotation.set(hang.pins, side * (Math.PI / 2 + 0.06), 0, 'YXZ');
    cup.position.set(0, cupY - hanger.position.y, 0);
    hanger.add(cup);
    group.add(hanger);
    // Sliding steel extender from the yoke's swivel up into the band.
    group.add(
      place(box(0.006, 0.03, 0.014, trim, { radius: 0.002 }), side * CUP_X, top + 0.013, 0),
    );
    group.add(
      place(box(0.009, 0.012, 0.018, shell, { radius: 0.003 }), side * CUP_X, top + 0.002, 0),
    );
  }

  // The band: a hard outer arch over a padded leather cushion, both wide and flat.
  const band = new Group();
  const outer = makeMesh(new TorusGeometry(CUP_X, 0.0045, 10, 64, Math.PI), shell);
  outer.scale.z = 3.4;
  band.add(outer);
  band.add(bandCushion(finishes));
  band.position.y = 0.022;
  // A headband is taller than a semicircle.
  band.scale.y = 1.12;
  group.add(band);
  return group;
}

/**
 * Headphones hung on an aluminium stand: a weighted round foot, a slim post
 * and a rubber-lined saddle that the band rests on.
 */
export function headphoneStand(): Group {
  const group = new Group();
  const aluminium = new MeshStandardMaterial({
    color: '#a9adb3',
    roughness: 0.34,
    metalness: 0.9,
  });
  const rubber = new MeshStandardMaterial({ color: '#1a1a1d', roughness: 0.85 });
  const height = 0.3;

  group.add(place(makeMesh(new CylinderGeometry(0.058, 0.06, 0.01, 48), aluminium), 0, 0.005, 0));
  // Rubber ring under the foot, so it sits on the wood instead of floating on it.
  group.add(place(makeMesh(new CylinderGeometry(0.056, 0.056, 0.002, 48), rubber), 0, 0.001, 0));
  group.add(
    place(makeMesh(new CylinderGeometry(0.0065, 0.0075, height, 20), aluminium), 0, height / 2, 0),
  );
  const saddle = makeMesh(new TorusGeometry(0.07, 0.007, 10, 32, 1.1), rubber);
  saddle.rotation.z = Math.PI / 2 - 0.55;
  saddle.scale.z = 2.6;
  saddle.position.y = height - 0.07 + 0.007;
  group.add(saddle);

  const phones = headphones();
  phones.position.y = height + 0.014 - BAND_INNER_TOP;
  group.add(phones);
  return group;
}

/**
 * The headphones' braided cable, in the coordinates `stand` is placed in: it
 * leaves the plug in the left cup, sags down onto the desk and runs back
 * past the lamp to drop over the back edge of the desk, towards the PC.
 */
export function headphoneCable(stand: Object3D): Mesh {
  stand.updateWorldMatrix(false, true);
  const jack = stand.getObjectByName(JACK);
  if (!jack) throw new Error('headphones have no jack');
  const start = jack.localToWorld(new Vector3());
  const down = jack.localToWorld(new Vector3(0, -0.012, 0));
  const onDesk = DESK.topY + CABLE_RADIUS;
  const back = ROOM.backZ + 0.004;
  const points = [
    start,
    down,
    // Stiff braid: it bows out before it settles on the wood.
    new Vector3(start.x - 0.006, start.y - 0.045, start.z + 0.012),
    new Vector3(start.x - 0.012, DESK.topY + 0.02, start.z + 0.03),
    new Vector3(start.x - 0.014, onDesk, start.z + 0.05),
    new Vector3(start.x - 0.004, onDesk, start.z + 0.075),
    new Vector3(start.x + 0.022, onDesk, start.z + 0.072),
    new Vector3(start.x + 0.03, onDesk, start.z + 0.048),
    new Vector3(start.x + 0.012, onDesk, start.z + 0.02),
    new Vector3(0.375, onDesk, -1.58),
    new Vector3(0.381, onDesk, -1.72),
    new Vector3(0.392, onDesk, -1.86),
    new Vector3(0.384, onDesk, -1.98),
    new Vector3(0.381, onDesk, -2.1),
    new Vector3(0.387, onDesk, back + 0.012),
    new Vector3(0.389, DESK.topY - 0.006, back),
    new Vector3(0.39, DESK.topY - 0.06, back),
  ];
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (a && b) length += a.distanceTo(b);
  }
  const braid = braidTexture();
  braid.repeat.set(length / (Math.PI * 2 * CABLE_RADIUS), 1);
  return tube(points, CABLE_RADIUS, new MeshStandardMaterial({ map: braid, roughness: 0.82 }), {
    segments: 400,
    radialSegments: 10,
  });
}
