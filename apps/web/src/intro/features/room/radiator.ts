import {
  type BufferGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { fadeGrazingLight, metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';

/** Distance between sections along the radiator, as on a real cast-iron one. */
const PITCH = 0.06;
const BOTTOM = 0.14;
const TOP = 0.62;
const COLUMN = 0.0105;
/** The three columns of a section, out from the wall. */
const DEPTHS = [0.052, 0.078, 0.104];
const HUB_DEPTH = 0.078;
const SECTION_DEPTH = 0.052;

/**
 * A three-column cast-iron radiator in satin white paint: every section's
 * columns joined by round hubs top and bottom, standing on two feet, with a
 * thermostatic valve on one end, a lockshield on the other, a bleed screw
 * and copper pipes rising through the floor.
 *
 * `wall` is the wall face (x grows into the room), `z` the centre and `span`
 * the length along the wall.
 */
export function buildRadiator(wall: number, z: number, span: number): Group {
  const group = new Group();
  // Its columns are thin and close, so seen along the wall their lit sides
  // would shimmer as slivers; see fadeGrazingLight.
  const paint = fadeGrazingLight(new MeshStandardMaterial({ color: '#e6e3dc', roughness: 0.42 }));
  const sections = Math.round(span / PITCH);
  const length = sections * PITCH;
  const start = z - length / 2 + PITCH / 2;

  const parts: BufferGeometry[] = [];
  const columnLength = TOP - BOTTOM - COLUMN * 2;
  for (let i = 0; i < sections; i++) {
    const sz = start + i * PITCH;
    for (const depth of DEPTHS) {
      parts.push(
        new CapsuleGeometry(COLUMN, columnLength, 4, 12).translate(
          wall + depth,
          (TOP + BOTTOM) / 2,
          sz,
        ),
      );
    }
    // The loops joining the columns at top and bottom, then the hubs between sections.
    for (const hy of [BOTTOM + 0.035, TOP - 0.035]) {
      parts.push(
        new CylinderGeometry(0.009, 0.009, SECTION_DEPTH, 10)
          .rotateZ(Math.PI / 2)
          .translate(wall + HUB_DEPTH, hy, sz),
      );
      if (i < sections - 1)
        parts.push(
          new CylinderGeometry(0.017, 0.017, PITCH, 16)
            .rotateX(Math.PI / 2)
            .translate(wall + HUB_DEPTH, hy, sz + PITCH / 2),
        );
    }
  }
  group.add(makeMesh(mergeGeometries(parts.map((part) => part.toNonIndexed())), paint));

  // Feet under the second section from each end.
  for (const fz of [start + PITCH, start + (sections - 2) * PITCH])
    group.add(
      place(box(0.085, BOTTOM, 0.03, paint, { radius: 0.006 }), wall + HUB_DEPTH, BOTTOM / 2, fz),
    );

  const copper = metal('#b0714a', 0.38);
  const brass = metal('#b5a06a', 0.32);
  const valveY = BOTTOM + 0.035;
  const end = z + length / 2;
  const other = z - length / 2;

  // Thermostatic valve: brass body into the bottom hub, white head on top.
  const body = makeMesh(new CylinderGeometry(0.011, 0.011, 0.06, 16).rotateX(Math.PI / 2), brass);
  body.position.set(wall + HUB_DEPTH, valveY, end);
  group.add(body);
  const head = makeMesh(
    new CylinderGeometry(0.023, 0.025, 0.07, 28),
    new MeshStandardMaterial({ color: '#f1f0eb', roughness: 0.48 }),
  );
  head.position.set(wall + HUB_DEPTH, valveY + 0.045, end + 0.012);
  group.add(head);
  // Grip flutes round the head and its numbered setting dot.
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const flute = box(
      0.003,
      0.05,
      0.004,
      new MeshStandardMaterial({ color: '#e3e1db', roughness: 0.5 }),
      {
        castShadow: false,
      },
    );
    flute.position.set(
      wall + HUB_DEPTH + Math.cos(angle) * 0.0245,
      valveY + 0.05,
      end + 0.012 + Math.sin(angle) * 0.0245,
    );
    flute.rotation.y = -angle;
    group.add(flute);
  }
  // Lockshield on the other end: a body with a plain white cap.
  const shield = makeMesh(new CylinderGeometry(0.011, 0.011, 0.05, 16).rotateX(Math.PI / 2), brass);
  shield.position.set(wall + HUB_DEPTH, valveY, other);
  group.add(shield);
  group.add(
    place(
      makeMesh(
        new CylinderGeometry(0.011, 0.012, 0.03, 20),
        new MeshStandardMaterial({ color: '#f1f0eb', roughness: 0.48 }),
      ),
      wall + HUB_DEPTH,
      valveY + 0.022,
      other - 0.01,
    ),
  );
  // Bleed screw in the top hub at the lockshield end.
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.004, 0.004, 0.012, 10).rotateX(Math.PI / 2), brass),
      wall + HUB_DEPTH,
      TOP - 0.035,
      other + 0.014,
    ),
  );

  // Copper pipes: down from each valve, bent, into the floor through a collar.
  for (const [pz, fromY] of [
    [end + 0.026, valveY],
    [other - 0.022, valveY],
  ] as const) {
    group.add(
      tube(
        [
          new Vector3(wall + HUB_DEPTH, fromY - 0.005, pz),
          new Vector3(wall + HUB_DEPTH, fromY - 0.06, pz),
          new Vector3(wall + HUB_DEPTH - 0.004, -0.02, pz),
        ],
        0.0075,
        copper,
        { segments: 12, radialSegments: 12 },
      ),
    );
    const collar = makeMesh(
      new SphereGeometry(0.02, 20, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new MeshStandardMaterial({ color: '#e6e3dc', roughness: 0.5 }),
      { castShadow: false },
    );
    collar.scale.y = 0.18;
    collar.position.set(wall + HUB_DEPTH - 0.004, 0, pz);
    group.add(collar);
  }
  return group;
}
