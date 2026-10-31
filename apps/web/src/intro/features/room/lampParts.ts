import {
  CylinderGeometry,
  Group,
  type Material,
  MeshStandardMaterial,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM } from '@/intro/shared/layout';
import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, rod, tube } from '@/intro/shared/render/meshes';

const UP = new Vector3(0, 1, 0);

/** Hinge barrel across the arm at `at`, with a tension knob on the outer end. */
function hinge(at: Vector3, axis: Vector3, paint: Material, knob: Material, length = 0.034) {
  const group = new Group();
  group.add(makeMesh(new CylinderGeometry(0.0105, 0.0105, length, 24), paint));
  const cap = makeMesh(new CylinderGeometry(0.0085, 0.0085, 0.009, 24), knob);
  cap.position.y = length / 2 + 0.0045;
  group.add(cap);
  // Grip ribs round the knob.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const rib = box(0.0016, 0.008, 0.0012, knob, { castShadow: false });
    rib.position.set(Math.cos(angle) * 0.0088, length / 2 + 0.0045, Math.sin(angle) * 0.0088);
    rib.rotation.y = -angle;
    group.add(rib);
  }
  group.position.copy(at);
  group.quaternion.setFromUnitVectors(UP, axis);
  return group;
}

/** A close-wound tension spring from `from` to `to`, as on a balanced-arm lamp. */
function spring(from: Vector3, to: Vector3, steel: Material) {
  const axis = to.clone().sub(from);
  const length = axis.length();
  axis.normalize();
  const u = new Vector3(1, 0, 0).cross(axis);
  if (u.lengthSq() < 1e-4) u.set(0, 0, 1).cross(axis);
  u.normalize();
  const v = axis.clone().cross(u);
  const radius = 0.0052;
  const wire = 0.00085;
  // Coils sit almost touching, as a spring at rest does.
  const turns = Math.floor((length - 0.02) / (wire * 2.3));
  const points: Vector3[] = [from.clone()];
  const start = 0.01;
  for (let i = 0; i <= turns * 10; i++) {
    const t = i / (turns * 10);
    const angle = t * turns * Math.PI * 2;
    points.push(
      from
        .clone()
        .addScaledVector(axis, start + t * (length - start * 2))
        .addScaledVector(u, Math.cos(angle) * radius)
        .addScaledVector(v, Math.sin(angle) * radius),
    );
  }
  points.push(to.clone());
  return tube(points, wire, steel, { segments: points.length * 2, radialSegments: 5 });
}

export interface LampFrame {
  base: Vector3;
  pivot: Vector3;
  elbow: Vector3;
  head: Vector3;
  /** Where the shade's rim sits and which way it faces. */
  shade: { center: Vector3; pointing: Vector3; rimRadius: number; rimHeight: number };
}

/**
 * The working details of a balanced-arm lamp: hinge barrels with knurled
 * knobs, the two tension springs on the lower arm, a rolled rim and socket
 * on the shade, a rocker switch on the base and the cloth cable clipped down
 * the arm and away off the back of the desk.
 */
export function lampDetails(frame: LampFrame, paint: Material): Group {
  const group = new Group();
  const { base, pivot, elbow, head, shade } = frame;
  const knob = new MeshStandardMaterial({ color: '#0e0f11', roughness: 0.6 });
  const steel = metal('#9a9da3', 0.3);

  // Hinges turn about the normal of the plane the arms move in.
  const lower = elbow.clone().sub(pivot);
  const upper = head.clone().sub(elbow);
  const normal = lower.clone().cross(upper).normalize();
  group.add(hinge(pivot, normal, paint, knob, 0.04));
  group.add(hinge(elbow, normal, paint, knob));
  group.add(hinge(head, normal, paint, knob, 0.028));

  // Springs on either side of the lower arm, hooked to the base yoke and a third of the way up.
  for (const side of [-1, 1]) {
    const offset = normal.clone().multiplyScalar(0.015 * side);
    group.add(
      spring(
        pivot
          .clone()
          .add(offset)
          .add(new Vector3(0, 0.012, 0)),
        pivot.clone().addScaledVector(lower, 0.42).add(offset),
        steel,
      ),
    );
    // Hook posts the springs hang between.
    group.add(
      rod(
        pivot.clone().addScaledVector(lower, 0.42).add(offset),
        pivot.clone().addScaledVector(lower, 0.42),
        0.0016,
        paint,
      ),
    );
  }

  // Shade: a rolled lip at the rim and the socket housing behind it.
  const turn = new Quaternion().setFromUnitVectors(UP, shade.pointing);
  const lip = makeMesh(
    new TorusGeometry(shade.rimRadius, 0.0024, 8, 48).rotateX(Math.PI / 2),
    paint,
    { castShadow: false },
  );
  lip.position.copy(shade.center).addScaledVector(shade.pointing, shade.rimHeight);
  lip.quaternion.copy(turn);
  group.add(lip);
  const socket = makeMesh(new CylinderGeometry(0.017, 0.019, 0.032, 24), paint);
  socket.position.copy(shade.center).addScaledVector(shade.pointing, -0.006);
  socket.quaternion.copy(turn);
  group.add(socket);

  // Rocker switch on the front of the base.
  const rocker = box(0.012, 0.006, 0.02, knob, { radius: 0.002, castShadow: false });
  rocker.position.set(base.x + 0.045, base.y + 0.024, base.z + 0.035);
  rocker.rotation.set(0.15, 0.6, 0);
  group.add(rocker);

  // Cloth cable: out of the socket, along under the upper arm, a slack loop
  // past the elbow, down beside the lower arm, then off the back of the desk.
  const side = normal.clone().multiplyScalar(-0.012);
  const along = (a: Vector3, b: Vector3, t: number, sag: number) =>
    a
      .clone()
      .lerp(b, t)
      .add(side)
      .add(new Vector3(0, -0.012 - sag, 0));
  const socketBack = shade.center.clone().addScaledVector(shade.pointing, -0.025);
  const cable = [
    socketBack,
    along(head, elbow, 0.1, 0.002),
    along(head, elbow, 0.35, 0.008),
    along(head, elbow, 0.65, 0.008),
    along(head, elbow, 0.92, 0.004),
    elbow
      .clone()
      .add(side)
      .add(new Vector3(-0.02, -0.035, -0.012)),
    along(elbow, pivot, 0.25, 0),
    along(elbow, pivot, 0.6, 0),
    along(elbow, pivot, 0.9, -0.004),
    base.clone().add(new Vector3(-0.03, 0.03, -0.05)),
    base.clone().add(new Vector3(-0.05, 0.004, -0.085)),
    new Vector3(base.x - 0.07, DESK.topY + 0.0025, ROOM.backZ + 0.03),
    new Vector3(base.x - 0.075, DESK.topY - 0.012, ROOM.backZ + 0.006),
    new Vector3(base.x - 0.08, DESK.topY - 0.3, ROOM.backZ + 0.01),
  ];
  group.add(
    tube(cable, 0.0022, new MeshStandardMaterial({ color: '#141518', roughness: 0.85 }), {
      segments: 240,
      radialSegments: 8,
    }),
  );
  return group;
}
