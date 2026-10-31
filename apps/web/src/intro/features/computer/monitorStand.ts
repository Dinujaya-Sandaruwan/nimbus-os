import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MeshStandardMaterial,
  Path,
  Shape,
  Vector3,
} from 'three';

import { DESK, MONITOR, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';

/** A rectangle with round corners, centred on the origin. */
function roundedRect(path: Shape | Path, width: number, height: number, radius: number) {
  const x = -width / 2;
  const y = -height / 2;
  path.moveTo(x + radius, y);
  path.lineTo(x + width - radius, y);
  path.quadraticCurveTo(x + width, y, x + width, y + radius);
  path.lineTo(x + width, y + height - radius);
  path.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  path.lineTo(x + radius, y + height);
  path.quadraticCurveTo(x, y + height, x, y + height - radius);
  path.lineTo(x, y + radius);
  path.quadraticCurveTo(x, y, x + radius, y);
  return path;
}

function extrude(shape: Shape, depth: number, bevel: number) {
  return new ExtrudeGeometry(shape, {
    depth: depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 12,
  }).translate(0, 0, bevel);
}

/** Where the neck stands, relative to the monitor's centre. */
const NECK_Z = -0.07;
const HOLE_Y = 0.075;

/**
 * Height-adjustable stand: a bevelled foot, a neck with a cable-management
 * cut-out near the bottom, and the tilt hinge into the VESA plate.
 */
export function buildMonitorStand(): Group {
  const group = new Group();
  const { x, y, z } = MONITOR;
  const satin = new MeshStandardMaterial({ color: '#3b3e44', roughness: 0.38, metalness: 0.75 });
  const rubber = new MeshStandardMaterial({ color: '#111214', roughness: 0.9 });

  // Foot: a soft-edged plate, lying flat on the desk.
  const footThickness = 0.011;
  const foot = makeMesh(
    extrude(roundedRect(new Shape(), 0.25, 0.185, 0.035) as Shape, footThickness, 0.003).rotateX(
      -Math.PI / 2,
    ),
    satin,
  );
  foot.position.set(x, DESK.topY + 0.0012, z - 0.012);
  group.add(foot);
  // Rubber pad under the foot, just visible as a dark line at the desk.
  group.add(
    place(
      box(0.236, 0.0013, 0.17, rubber, { castShadow: false }),
      x,
      DESK.topY + 0.0007,
      z - 0.012,
    ),
  );

  // Neck: rounded column with an oval cut-out for the cables.
  const neckBottom = DESK.topY + 0.0012 + footThickness;
  const neckTop = y - 0.02;
  const neckHeight = neckTop - neckBottom;
  const neckShape = roundedRect(new Shape(), 0.06, neckHeight, 0.012) as Shape;
  const hole = new Path();
  hole.absellipse(0, -neckHeight / 2 + HOLE_Y, 0.015, 0.024, 0, Math.PI * 2, true);
  neckShape.holes.push(hole);
  const neck = makeMesh(extrude(neckShape, 0.022, 0.003), satin);
  neck.position.set(x, neckBottom + neckHeight / 2, z + NECK_Z - 0.011);
  group.add(neck);

  // Tilt hinge into the VESA plate on the back of the housing.
  const hinge = makeMesh(new CylinderGeometry(0.011, 0.011, 0.07, 24).rotateZ(Math.PI / 2), satin);
  hinge.position.set(x, neckTop - 0.004, z + NECK_Z + 0.006);
  group.add(hinge);
  group.add(place(box(0.1, 0.1, 0.006, satin, { radius: 0.004 }), x, y - 0.02, z - 0.056));

  // Power and DisplayPort cables: out of the ports under the housing,
  // round the sides of the neck, down its back past the cut-out and off the back of the desk.
  const cable = new MeshStandardMaterial({ color: '#1a1b1e', roughness: 0.55 });
  const holeY = neckBottom + HOLE_Y;
  const backZ = z + NECK_Z - 0.02;
  for (const [offset, radius, port] of [
    [-0.006, 0.0034, -0.05],
    [0.006, 0.0028, 0.045],
  ] as const) {
    const cx = x + offset;
    group.add(
      tube(
        [
          // Plugged up into the ports under the housing.
          new Vector3(x + port, y - 0.13, z - 0.036),
          new Vector3(x + port, y - 0.155, z - 0.05),
          new Vector3(x + port * 0.7, y - 0.175, backZ - 0.002),
          // Down the back of the neck, seen through the cut-out from the front.
          new Vector3(cx, holeY + 0.04, backZ - 0.003),
          new Vector3(cx, holeY - 0.02, backZ - 0.005),
          new Vector3(cx + 0.008, DESK.topY + 0.02, backZ - 0.02),
          new Vector3(cx + 0.02, DESK.topY + 0.0045, backZ - 0.06),
          new Vector3(cx + 0.06, DESK.topY + radius, ROOM.backZ + 0.03),
          new Vector3(cx + 0.075, DESK.topY - 0.012, ROOM.backZ + 0.006),
          new Vector3(cx + 0.08, DESK.topY - 0.25, ROOM.backZ + 0.008),
        ],
        radius,
        cable,
        { segments: 160, radialSegments: 10 },
      ),
    );
  }
  return group;
}
