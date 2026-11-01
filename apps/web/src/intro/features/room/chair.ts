import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MathUtils,
  type Material,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK } from '@/intro/shared/layout';
import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import {
  backPanel,
  leatherette,
  pipingLeather,
  rearPanel,
  seatPanel,
  smoothstep,
  softBox,
  upholstery,
} from './chairParts';
import { type PaddedShape, piping, strap } from './chairTrim';

/** Seat cushion: 52 by 50 cm, with raised side bolsters and a front that rolls down. */
const SEAT = { width: 0.52, height: 0.1, depth: 0.5, y: 0.455, z: 0.02 };
/** Backrest: 82 cm tall, its foot at the back of the seat. */
const BACK = { width: 0.52, height: 0.84, depth: 0.12 };
/** Where the backrest pivots, and how far it leans back. */
const PIVOT = new Vector3(0, 0.44, -0.235);
const RECLINE = -0.14;
/** Reach of the five-star base's legs, and the height of their top at the hub. */
const LEG_REACH = 0.315;
const WHEEL_RADIUS = 0.025;

/** Width of the backrest at a height from 0 (foot) to 1 (top): wide wings, a waist, shoulders, a narrow head. */
function backWidth(t: number): number {
  const waist = 1 - 0.09 * smoothstep(0.05, 0.32, t) + 0.09 * smoothstep(0.32, 0.66, t);
  return waist * (1 - 0.36 * smoothstep(0.78, 0.86, t));
}

function seatGeometry() {
  const halfW = SEAT.width / 2;
  const halfH = SEAT.height / 2;
  const halfD = SEAT.depth / 2;
  return softBox(SEAT.width, SEAT.height, SEAT.depth, 0.035, [26, 4, 24], (p) => {
    // How far up the cushion's thickness this point is: the base stays flat.
    const up = MathUtils.clamp((p.y + halfH) / (2 * halfH), 0, 1);
    const across = Math.abs(p.x) / halfW;
    // Side bolsters rise, the middle sags where someone sits.
    p.y += up * 0.04 * smoothstep(0.5, 0.9, across);
    const sit = Math.max(0, 1 - across * across) * Math.max(0, 1 - ((p.z + 0.03) / halfD) ** 2);
    p.y -= up * 0.016 * sit;
    // Waterfall front edge.
    p.y -= up * 0.028 * smoothstep(0.12, 0.25, p.z);
    // Bolsters lean in a little at the top.
    p.x *= 1 - up * 0.03 * smoothstep(0.6, 1, across);
  });
}

/** Edge radius of the backrest: tight enough that its outline reads crisp. */
const BACK_RADIUS = 0.032;

/** Bends the backrest's box into its shape: wings, a waist, shoulders, a narrow head. */
function bendBack(p: Vector3) {
  const t = p.y / BACK.height + 0.5;
  const across = Math.abs(p.x) / (BACK.width / 2);
  p.x *= backWidth(t);
  // Wings fold forward round the sitter, fading out at the head.
  const wing = smoothstep(0.45, 0.98, across) * (1 - smoothstep(0.72, 0.84, t));
  p.z += 0.075 * wing * smoothstep(0, 0.12, t);
  // The whole back is slightly dished, its middle (lumbar) proud.
  p.z += 0.02 * Math.exp(-(((t - 0.32) / 0.18) ** 2)) - 0.035 * (t - 0.5) ** 2;
}

const BACK_SHAPE: PaddedShape = {
  half: new Vector3(BACK.width / 2, BACK.height / 2, BACK.depth / 2),
  radius: BACK_RADIUS,
  deform: bendBack,
};

/**
 * A padded pillow: a soft box whose front and back swell a little in the
 * middle, firm enough to keep a defined, piped edge.
 */
function pillowShape(width: number, height: number, depth: number): PaddedShape {
  return {
    half: new Vector3(width / 2, height / 2, depth / 2),
    radius: Math.min(height, depth) * 0.28,
    deform: (p) => {
      const swell =
        Math.max(0, 1 - (p.x / (width / 2)) ** 2) * Math.max(0, 1 - (p.y / (height / 2)) ** 2);
      p.z *= 1 + 0.18 * swell;
    },
  };
}

function paddedGeometry(shape: PaddedShape, segments: [number, number, number]) {
  const { half, radius, deform } = shape;
  return softBox(half.x * 2, half.y * 2, half.z * 2, radius, segments, deform);
}

/** A twin-wheel caster turned to `swivel`: wheels, the hood between them and the stem. */
function caster(swivel: number, nylon: Material, rubber: Material) {
  const group = new Group();
  group.add(place(makeMesh(new CylinderGeometry(0.007, 0.007, 0.022, 10), nylon), 0, 0.066, 0));
  group.add(
    makeMesh(
      softBox(0.026, 0.036, 0.052, 0.011, [4, 4, 6], (p) => {
        // The hood sweeps back from the stem over the wheels.
        p.y += p.z * 0.25;
      }),
      nylon,
    ),
  );
  group.children[1]?.position.set(0, 0.046, -0.012);
  for (const side of [-1, 1]) {
    const wheel = makeMesh(new CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.013, 28), rubber);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.0205, WHEEL_RADIUS, -0.014);
    group.add(wheel);
    // Hub cap on the outer face.
    const hub = makeMesh(new CylinderGeometry(0.009, 0.009, 0.002, 16), nylon, {
      castShadow: false,
    });
    hub.rotation.z = Math.PI / 2;
    hub.position.set(side * 0.0275, WHEEL_RADIUS, -0.014);
    group.add(hub);
  }
  group.rotation.y = swivel;
  return group;
}

/** Five-star nylon base on twin-wheel casters, each turned its own way as a chair's always are. */
function base(nylon: Material, rubber: Material) {
  const group = new Group();
  const rng = createRng(77);
  const length = LEG_REACH - 0.03;
  group.add(place(makeMesh(new CylinderGeometry(0.045, 0.05, 0.06, 32), nylon), 0, 0.1, 0));
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.3;
    const leg = makeMesh(
      softBox(length, 0.05, 0.052, 0.014, [12, 3, 3], (p) => {
        const t = p.x / length + 0.5;
        // Deep at the hub, tapering and dipping to the caster socket.
        p.y *= 1 - 0.42 * t;
        p.z *= 1 - 0.3 * t;
        p.y -= 0.022 * t * t;
        // A rib along the top.
        if (p.y > 0) p.y += 0.004 * Math.max(0, 1 - Math.abs(p.z) / 0.012);
      }),
      nylon,
    );
    leg.position.set(
      Math.cos(angle) * (0.03 + length / 2),
      0.1,
      Math.sin(angle) * (0.03 + length / 2),
    );
    leg.rotation.y = -angle;
    group.add(leg);
    const tip = new Vector3(Math.cos(angle) * LEG_REACH, 0, Math.sin(angle) * LEG_REACH);
    group.add(place(caster(rng() * Math.PI * 2, nylon, rubber), tip.x, 0, tip.z));
  }
  return group;
}

/** Gas lift with its telescoping dust cover, tilt mechanism and its levers. */
function column(nylon: Material, steel: Material) {
  const group = new Group();
  const tiers = [
    { r: 0.034, y0: 0.12, y1: 0.2 },
    { r: 0.031, y0: 0.19, y1: 0.27 },
    { r: 0.028, y0: 0.26, y1: 0.33 },
  ];
  for (const tier of tiers) {
    group.add(
      place(
        makeMesh(new CylinderGeometry(tier.r, tier.r + 0.001, tier.y1 - tier.y0, 32), nylon),
        0,
        (tier.y0 + tier.y1) / 2,
        0,
      ),
    );
    // The lip at the top of each tier.
    const lip = makeMesh(new TorusGeometry(tier.r, 0.0025, 6, 32).rotateX(Math.PI / 2), nylon, {
      castShadow: false,
    });
    group.add(place(lip, 0, tier.y1, 0));
  }
  group.add(place(makeMesh(new CylinderGeometry(0.014, 0.014, 0.05, 20), steel), 0, 0.35, 0));

  // The mechanism under the seat, and its tension knob below the front.
  group.add(place(box(0.2, 0.05, 0.24, steel, { radius: 0.012 }), 0, 0.37, -0.01));
  const knob = makeMesh(new CylinderGeometry(0.03, 0.03, 0.03, 24), nylon);
  group.add(place(knob, 0, 0.33, 0.08));
  group.add(place(makeMesh(new CylinderGeometry(0.008, 0.008, 0.03, 10), steel), 0, 0.355, 0.08));

  // Height lever out to the right, ending in a flat paddle.
  group.add(rod(new Vector3(0.08, 0.37, 0.05), new Vector3(0.2, 0.38, 0.08), 0.005, steel));
  group.add(
    place(box(0.055, 0.009, 0.026, nylon, { radius: 0.004 }), 0.225, 0.382, 0.085, [0, -0.25, 0]),
  );
  return group;
}

/** A 3D armrest: bracket from the mechanism, cover over the post, adjuster button and pad. */
function armrest(side: -1 | 1, nylon: Material, steel: Material, pad: Material) {
  const group = new Group();
  const x = side * 0.295;
  group.add(place(box(0.2, 0.018, 0.06, steel, { radius: 0.006 }), side * 0.19, 0.37, -0.03));
  group.add(place(box(0.04, 0.24, 0.065, nylon, { radius: 0.012 }), x, 0.49, -0.03));
  // Seam where the post's two covers meet.
  group.add(place(box(0.041, 0.2, 0.002, steel, { castShadow: false }), x, 0.49, -0.03));
  // Height button on the front of the post.
  group.add(place(box(0.022, 0.034, 0.012, nylon, { radius: 0.005 }), x, 0.56, 0.006));
  group.add(place(box(0.03, 0.02, 0.05, steel, { radius: 0.006 }), x, 0.615, -0.03));
  group.add(
    place(
      makeMesh(
        softBox(0.095, 0.032, 0.27, 0.014, [6, 3, 14], (p) => {
          // Pads are a little domed and dip in the middle where an elbow sits.
          p.y += 0.004 * (1 - (p.x / 0.0475) ** 2);
          p.y -= 0.003 * Math.exp(-((p.z / 0.06) ** 2));
        }),
        pad,
      ),
      x,
      0.64,
      0.0,
    ),
  );
  return group;
}

/**
 * A racing-style desk chair in black leatherette with oxblood panels:
 * sculpted seat with bolsters and a waterfall front, a winged backrest with
 * quilted panels, double-needle stitching and harness slots, head and lumbar
 * pillows on straps, 3D armrests, tilt mechanism with its levers, a gas lift
 * under a telescoping cover and a five-star base on twin-wheel casters.
 *
 * Pulled back from the desk and swung round, as if someone has just got up.
 */
export function buildChair(): Group {
  const group = new Group();
  group.name = 'chair';
  const plain = leatherette();
  const seatTop = upholstery(seatPanel());
  const backFront = upholstery(backPanel());
  const backRear = upholstery(rearPanel());
  const nylon = new MeshStandardMaterial({ color: '#1b1c1f', roughness: 0.46 });
  const rubber = new MeshStandardMaterial({ color: '#121213', roughness: 0.62 });
  const steel = new MeshStandardMaterial({ color: '#2b2c30', roughness: 0.42, metalness: 0.55 });

  group.add(base(nylon, rubber), column(nylon, steel));
  group.add(place(box(0.46, 0.022, 0.44, nylon, { radius: 0.008 }), 0, 0.402, 0));
  group.add(
    place(
      makeMesh(seatGeometry(), [plain, plain, seatTop, plain, plain, plain]),
      0,
      SEAT.y,
      SEAT.z,
    ),
  );
  for (const side of [-1, 1] as const) group.add(armrest(side, nylon, steel, plain));

  const pipe = pipingLeather();
  const back = new Group();
  // The shell and its trim share one frame, centred on the shell.
  const shell = new Group();
  shell.position.y = BACK.height / 2;
  shell.add(
    makeMesh(paddedGeometry(BACK_SHAPE, [24, 40, 4]), [
      plain,
      plain,
      plain,
      plain,
      backFront,
      backRear,
    ]),
  );
  // Oxblood piping welted into both edges, up the sides and over the top.
  const foot = -BACK.height / 2 + 0.03;
  for (const face of [1, -1] as const)
    shell.add(
      makeMesh(piping(BACK_SHAPE, face, 0.0055, { bottom: foot }), pipe, { castShadow: false }),
    );
  back.add(shell);

  // Head pillow, piped front and back, on a webbing strap round the head
  // of the backrest that buckles at the rear.
  const headShape = pillowShape(0.26, 0.14, 0.065);
  const head = new Group();
  head.add(makeMesh(paddedGeometry(headShape, [12, 8, 4]), plain));
  for (const face of [1, -1] as const)
    head.add(
      makeMesh(piping(headShape, face, 0.0042, { closed: true }), pipe, { castShadow: false }),
    );
  back.add(place(head, 0, 0.72, 0.088));
  const webbing = new MeshStandardMaterial({
    color: '#161618',
    roughness: 0.85,
    side: DoubleSide,
  });
  const band = strap(BACK_SHAPE, 0.745 - BACK.height / 2, 0.026, 0.0025);
  shell.add(makeMesh(band.geometry, webbing, { castShadow: false }));
  shell.add(
    place(
      box(0.04, 0.034, 0.008, nylon, { radius: 0.003, castShadow: false }),
      band.rear.x,
      band.rear.y,
      band.rear.z - 0.004,
    ),
  );

  const lumbarShape = pillowShape(0.3, 0.16, 0.085);
  const lumbar = new Group();
  lumbar.add(makeMesh(paddedGeometry(lumbarShape, [12, 8, 4]), plain));
  lumbar.add(
    makeMesh(piping(lumbarShape, 1, 0.0042, { closed: true }), pipe, { castShadow: false }),
  );
  back.add(place(lumbar, 0, 0.2, 0.115, [0.06, 0, 0]));
  back.position.copy(PIVOT);
  back.rotation.x = RECLINE;
  group.add(back);

  // Recline brackets from under the seat up into the back, with hinge covers.
  for (const side of [-1, 1]) {
    const x = side * 0.245;
    group.add(place(box(0.012, 0.03, 0.22, steel, { radius: 0.004 }), x, 0.39, -0.12));
    group.add(
      place(
        makeMesh(new CylinderGeometry(0.04, 0.04, 0.02, 28).rotateZ(Math.PI / 2), nylon),
        side * 0.25,
        0.43,
        -0.225,
      ),
    );
  }
  // Recline lever on the right, below the hinge.
  group.add(rod(new Vector3(0.25, 0.4, -0.2), new Vector3(0.27, 0.38, -0.08), 0.005, steel));
  group.add(place(box(0.012, 0.022, 0.05, nylon, { radius: 0.005 }), 0.272, 0.378, -0.06));

  // Pulled out from the desk, left of the keyboard, swung towards the room.
  group.position.set(0.5, 0, DESK.frontZ + 0.46);
  group.rotation.y = Math.PI - 1.0;
  return group;
}
