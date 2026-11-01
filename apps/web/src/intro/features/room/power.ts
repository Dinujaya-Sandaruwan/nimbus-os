import {
  CylinderGeometry,
  Group,
  type Material,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM, TOWER } from '@/intro/shared/layout';
import { metal, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';

/** Centre of the extension lead on the floor behind the desk, and its slight skew. */
const STRIP = { x: 1.95, z: ROOM.backZ + 0.12, yaw: 0.05, length: 0.4, height: 0.042 };
const SOCKET_PITCH = 0.055;
const FIRST_SOCKET = -0.125;
/** Wall socket below the desk. */
const WALL_SOCKET = { x: 1.72, y: 0.32 };
/** Behind the desk top, where cables come down between it and the wall. */
const GAP_Z = ROOM.backZ + 0.009;
const UNDER_DESK = DESK.topY - DESK.thickness - 0.004;
/** Where the monitor's cord comes down, behind the stand. */
const MONITOR_DROP_X = 1.24;

/** Orients a group so its local +y is `out` and local +z is `exit`. */
function orient(group: Group, out: Vector3, exit: Vector3) {
  const side = out.clone().cross(exit).normalize();
  group.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, out, exit));
}

/**
 * An angled Schuko plug: a round body with finger-grip ribs and a domed
 * back, the cable leaving sideways through a ribbed strain relief. Its
 * origin sits on the socket face; returns where the cable starts.
 */
function plug(at: Vector3, out: Vector3, exit: Vector3, material: Material) {
  const group = new Group();
  group.add(
    place(makeMesh(new CylinderGeometry(0.0182, 0.0192, 0.024, 32), material), 0, 0.013, 0),
  );
  const dome = makeMesh(
    new SphereGeometry(0.0182, 32, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    material,
    { castShadow: false },
  );
  dome.scale.y = 0.22;
  dome.position.y = 0.025;
  group.add(dome);
  // Finger grips on either flank.
  for (const flank of [-1, 1])
    for (let i = -2; i <= 2; i++) {
      const angle = Math.PI / 2 + flank * Math.PI * 0.5 + i * 0.16;
      const rib = box(0.0016, 0.017, 0.0024, material, { castShadow: false });
      rib.position.set(Math.sin(angle) * 0.0189, 0.013, Math.cos(angle) * 0.0189);
      rib.rotation.y = angle;
      group.add(rib);
    }
  // Strain relief: a tapered sleeve with rings moulded round it.
  const relief = makeMesh(
    new CylinderGeometry(0.0038, 0.006, 0.026, 18).rotateX(Math.PI / 2),
    material,
    { castShadow: false },
  );
  relief.position.set(0, 0.012, 0.0185 + 0.011);
  group.add(relief);
  for (let i = 0; i < 3; i++) {
    const ring = makeMesh(new TorusGeometry(0.0056 - i * 0.0005, 0.0011, 6, 18), material, {
      castShadow: false,
    });
    ring.position.set(0, 0.012, 0.0215 + i * 0.006);
    group.add(ring);
  }
  group.position.copy(at);
  orient(group, out, exit);
  group.updateMatrix();
  return { group, tail: new Vector3(0, 0.012, 0.0185 + 0.023).applyMatrix4(group.matrix) };
}

/**
 * A white USB-C charger plugged straight into the strip, its port facing the
 * wall with the cable's moulded boot pushed into it.
 */
function charger(at: Vector3, out: Vector3, exit: Vector3) {
  const group = new Group();
  const shell = plastic('#f2f1ed', 0.38);
  group.add(place(box(0.044, 0.038, 0.044, shell, { radius: 0.006 }), 0, 0.019, 0));
  // Seam round the shell where the two halves are welded.
  group.add(
    place(
      box(0.0445, 0.0012, 0.0445, plastic('#d9d8d3', 0.5), { radius: 0.006, castShadow: false }),
      0,
      0.026,
      0,
    ),
  );
  group.add(
    place(
      box(0.0095, 0.0036, 0.002, plastic('#18191c', 0.6), { radius: 0.0015, castShadow: false }),
      0,
      0.015,
      0.022,
    ),
  );
  // The cable's boot, seated in the port, and its strain relief.
  group.add(place(box(0.0118, 0.0068, 0.012, shell, { radius: 0.0026 }), 0, 0.015, 0.028));
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.0021, 0.0029, 0.007, 12).rotateX(Math.PI / 2), shell, {
        castShadow: false,
      }),
      0,
      0.015,
      0.0365,
    ),
  );
  group.position.copy(at);
  orient(group, out, exit);
  group.updateMatrix();
  return { group, tail: new Vector3(0, 0.015, 0.039).applyMatrix4(group.matrix) };
}

/** A round socket well in a face, with its two pin holes and earthing clips. */
function socketWell(material: Material) {
  const group = new Group();
  const dark = plastic('#1e1f22', 0.7);
  const recess = makeMesh(
    new CylinderGeometry(0.0186, 0.0186, 0.0012, 32),
    plastic('#cfccc5', 0.55),
    { castShadow: false },
  );
  recess.position.y = 0.0006;
  group.add(recess);
  group.add(
    makeMesh(new TorusGeometry(0.019, 0.0016, 8, 40).rotateX(Math.PI / 2), material, {
      castShadow: false,
    }),
  );
  for (const side of [-1, 1]) {
    group.add(
      place(
        makeMesh(new CylinderGeometry(0.0025, 0.0025, 0.0014, 14), dark, { castShadow: false }),
        side * 0.0095,
        0.0008,
        0,
      ),
    );
    group.add(
      place(
        box(0.008, 0.0016, 0.0016, metal('#a7a9ad', 0.4), { castShadow: false }),
        0,
        0.0009,
        side * 0.0172,
      ),
    );
  }
  return group;
}

/** A cable that lies along the floor wherever it runs at ground level. */
function cable(points: Vector3[], radius: number, material: Material) {
  for (const point of points) point.y = Math.max(point.y, radius + 0.0004);
  return tube(points, radius, material, {
    segments: points.length * 24,
    radialSegments: 8,
  });
}

/**
 * Extension lead on the floor behind the desk: six sockets, a lit rocker
 * switch, its white lead running to the wall socket, and the desk's cables
 * hanging down behind the desk top and snaking across the floor into it.
 */
export function buildPower(): Group {
  const group = new Group();
  const white = plastic('#f1f0ec', 0.42);
  const black = plastic('#121316', 0.55);

  const strip = new Group();
  strip.position.set(STRIP.x, 0, STRIP.z);
  strip.rotation.y = STRIP.yaw;
  strip.updateMatrix();
  const world = (x: number, y: number, z: number) =>
    new Vector3(x, y, z).applyMatrix4(strip.matrix);
  const top = STRIP.height;
  strip.add(
    place(box(STRIP.length, top - 0.004, 0.064, white, { radius: 0.011 }), 0, top / 2 + 0.002, 0),
  );
  // Rubber feet lifting it off the floor.
  for (const fx of [-0.17, 0.17])
    for (const fz of [-0.02, 0.02])
      strip.add(
        place(
          makeMesh(new CylinderGeometry(0.005, 0.005, 0.003, 12), black, { castShadow: false }),
          fx,
          0.0015,
          fz,
        ),
      );
  // Lit rocker switch at the lead end, behind a clear red cover.
  strip.add(
    place(
      box(0.03, 0.006, 0.036, plastic('#d8d6d0', 0.5), { radius: 0.003, castShadow: false }),
      -0.168,
      top + 0.001,
      0,
    ),
  );
  strip.add(
    place(
      box(
        0.024,
        0.008,
        0.03,
        new MeshStandardMaterial({
          color: '#a3201a',
          emissive: '#ff3a1f',
          emissiveIntensity: 0.55,
          roughness: 0.25,
        }),
        { radius: 0.003, castShadow: false },
      ),
      -0.168,
      top + 0.005,
      0,
      [0, 0, 0.14],
    ),
  );

  const plugs: Group[] = [];
  const tails: Vector3[] = [];
  /** A direction in the strip's frame (x along it, z out towards the room), in the world. */
  const across = (x: number, z: number) =>
    new Vector3(x, 0, z).normalize().applyAxisAngle(new Vector3(0, 1, 0), STRIP.yaw);
  const toWall = across(0, -1);
  // Angled plugs turned so their cords leave forwards and to the side, clear
  // of the next plug: the monitor and lamp to the left, where their cords
  // come from, the tower to the right.
  const exits: (Vector3 | undefined)[] = [
    undefined,
    across(-0.55, 0.83),
    across(-0.55, 0.83),
    toWall,
    across(0.55, 0.83),
    undefined,
  ];
  // A cord leaves its plug level, droops over the strip's edge and lands on the floor.
  const fromPlug = (slot: number) => {
    const tail = tails[slot];
    const exit = exits[slot];
    if (!tail || !exit) return [];
    return [
      tail,
      tail
        .clone()
        .addScaledVector(exit, 0.014)
        .setY(tail.y - 0.004),
      tail.clone().addScaledVector(exit, 0.028).setY(0.026),
      tail.clone().addScaledVector(exit, 0.042).setY(0.006),
      tail.clone().addScaledVector(exit, 0.06).setY(0),
    ];
  };
  const intoPlug = (slot: number) => fromPlug(slot).reverse();
  for (let i = 0; i < 6; i++) {
    const local = new Vector3(FIRST_SOCKET + i * SOCKET_PITCH, top, 0);
    const well = socketWell(white);
    well.position.copy(local);
    strip.add(well);
    const at = local.clone().applyMatrix4(strip.matrix);
    const exit = exits[i];
    if (!exit) continue;
    const { group: body, tail } =
      i === 3
        ? charger(at, new Vector3(0, 1, 0), exit)
        : plug(at, new Vector3(0, 1, 0), exit, black);
    plugs.push(body);
    tails[i] = tail;
  }
  group.add(strip, ...plugs);

  // The lead: out of the switch end, round on the floor and up into the wall socket.
  const leadStart = world(-STRIP.length / 2 - 0.004, 0.02, 0);
  strip.add(
    place(
      makeMesh(new CylinderGeometry(0.006, 0.0045, 0.02, 16).rotateZ(Math.PI / 2), white, {
        castShadow: false,
      }),
      -STRIP.length / 2 - 0.008,
      0.02,
      0,
    ),
  );
  const wallFace = ROOM.backZ + 0.01;
  const wallPlug = plug(
    new Vector3(WALL_SOCKET.x, WALL_SOCKET.y, wallFace),
    new Vector3(0, 0, 1),
    new Vector3(0, -1, 0),
    white,
  );
  group.add(wallPlug.group);
  group.add(
    cable(
      [
        leadStart,
        world(-STRIP.length / 2 - 0.035, 0, 0.004),
        world(-STRIP.length / 2 - 0.055, 0, -0.03),
        new Vector3(1.712, 0, ROOM.backZ + 0.032),
        new Vector3(1.718, 0.05, ROOM.backZ + 0.025),
        new Vector3(1.72, 0.088, ROOM.backZ + 0.022),
        new Vector3(1.72, 0.17, wallFace + 0.016),
        wallPlug.tail,
      ],
      0.0036,
      white,
    ),
  );

  // Wall socket: a square plate with a round well, a switch and the plug in it.
  const plate = plastic('#ebe8e2', 0.4);
  group.add(
    place(
      box(0.084, 0.084, 0.01, plate, { radius: 0.008 }),
      WALL_SOCKET.x,
      WALL_SOCKET.y,
      ROOM.backZ + 0.005,
    ),
  );
  const wallWell = socketWell(plate);
  place(wallWell, WALL_SOCKET.x, WALL_SOCKET.y, wallFace, [Math.PI / 2, 0, 0]);
  group.add(wallWell);

  // Below the top of the skirting a cable has to clear its face, or it
  // vanishes into the board; these are the depths it keeps off the wall.
  const clear = (y: number) => ROOM.backZ + (y < 0.1 ? 0.028 : 0.008);
  const cloth = new MeshStandardMaterial({ color: '#141518', roughness: 0.85 });

  // Monitor and PC power cords, thicker, hanging from behind the desk top,
  // down the wall in front of the skirting and across the floor to the strip.
  const drop = (x: number, toward: number) => [
    new Vector3(x, UNDER_DESK, GAP_Z),
    new Vector3(x + toward * 0.008, 0.45, GAP_Z + 0.003),
    new Vector3(x + toward * 0.016, 0.16, clear(0.16) + 0.006),
    new Vector3(x + toward * 0.022, 0.07, clear(0.07)),
    new Vector3(x + toward * 0.032, 0.012, clear(0) + 0.008),
    new Vector3(x + toward * 0.05, 0, clear(0) + 0.03),
  ];
  group.add(
    cable(
      [
        ...drop(MONITOR_DROP_X, 1),
        new Vector3(1.45, 0, ROOM.backZ + 0.1),
        new Vector3(1.65, 0, ROOM.backZ + 0.165),
        new Vector3(1.78, 0, ROOM.backZ + 0.19),
        ...intoPlug(1),
      ],
      0.0034,
      black,
    ),
  );
  group.add(
    cable(
      [
        ...drop(TOWER.x - 0.04, 1),
        new Vector3(TOWER.x + 0.02, 0, ROOM.backZ + 0.13),
        new Vector3(TOWER.x - 0.01, 0, ROOM.backZ + 0.205),
        ...intoPlug(4),
      ],
      0.0042,
      black,
    ),
  );

  // Lamp: its cloth flex continues from where it drops off the back of the
  // desk, along the wall, then out in front of the monitor's cord to the strip.
  group.add(
    cable(
      [
        new Vector3(0.42, DESK.topY - 0.3, ROOM.backZ + 0.01),
        new Vector3(0.425, 0.2, clear(0.2) + 0.012),
        new Vector3(0.435, 0.06, clear(0.06)),
        new Vector3(0.46, 0.006, clear(0) + 0.004),
        new Vector3(0.6, 0, clear(0) + 0.006),
        new Vector3(0.95, 0, ROOM.backZ + 0.045),
        new Vector3(1.16, 0, ROOM.backZ + 0.12),
        new Vector3(1.35, 0, ROOM.backZ + 0.205),
        new Vector3(1.62, 0, ROOM.backZ + 0.25),
        new Vector3(1.84, 0, ROOM.backZ + 0.245),
        ...intoPlug(2),
      ],
      0.0022,
      cloth,
    ),
  );

  // Phone charger: a thin white cable out of the brick's back, behind the
  // strip, up the wall in front of the skirting and over the back of the
  // desk, its USB-C end left lying on the desk for the phone.
  const climbX = 1.81;
  const onDesk = DESK.topY + 0.0019;
  group.add(
    cable(
      [
        ...fromPlug(3),
        new Vector3(1.93, 0, ROOM.backZ + 0.045),
        new Vector3(climbX + 0.03, 0, clear(0) + 0.006),
        new Vector3(climbX + 0.004, 0.01, clear(0)),
        new Vector3(climbX, 0.06, clear(0.06) - 0.003),
        new Vector3(climbX - 0.002, 0.12, clear(0.12) + 0.004),
        new Vector3(climbX - 0.004, 0.4, clear(0.4)),
        new Vector3(climbX - 0.004, UNDER_DESK, GAP_Z - 0.003),
      ],
      0.0017,
      white,
    ),
  );
  group.add(
    cable(
      [
        new Vector3(climbX - 0.004, onDesk, ROOM.backZ + 0.002),
        new Vector3(climbX - 0.006, onDesk, ROOM.backZ + 0.035),
        new Vector3(climbX - 0.03, onDesk, ROOM.backZ + 0.08),
        new Vector3(1.74, onDesk, ROOM.backZ + 0.114),
        new Vector3(1.69, onDesk, ROOM.backZ + 0.13),
      ],
      0.0017,
      white,
    ),
  );
  // The loose end: a moulded boot and the metal plug.
  const end = new Group();
  end.add(place(box(0.022, 0.0062, 0.011, white, { radius: 0.0028 }), 0.011, 0, 0));
  end.add(
    place(
      box(0.0075, 0.0026, 0.0084, metal('#b9bbbf', 0.35), { radius: 0.0012, castShadow: false }),
      0.0255,
      0,
      0,
    ),
  );
  place(end, 1.69, DESK.topY + 0.0031, ROOM.backZ + 0.13, [0, -0.45, 0]);
  group.add(end);
  return group;
}
