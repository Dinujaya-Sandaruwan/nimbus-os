import {
  Group,
  type Material,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';

const UP = new Vector3(0, 1, 0);

/** Half-sizes of the body, in metres: about 7 cm across and 8.5 cm long. */
const BODY = { x: 0.034, y: 0.028, z: 0.042 };
const FLOOR = -0.62;

/**
 * The body: an egg sitting on a flat base, its back sweeping up into a
 * narrowing tail, as a vinyl bath duck is moulded. Its beak points to +z.
 */
function bodyGeometry() {
  const geometry = new SphereGeometry(1, 48, 32);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    let x = position.getX(i);
    let y = position.getY(i);
    let z = position.getZ(i);
    const back = Math.max(0, -z) ** 2;
    const upper = Math.max(0, y);
    y += back * upper * 0.95;
    z -= back * upper * 0.18;
    x *= 1 - back * upper * 0.45;
    // Full round chest in front.
    if (z > 0) y += z * z * 0.08;
    y = Math.max(y, FLOOR);
    position.setXYZ(i, x * BODY.x, (y - FLOOR) * BODY.y, z * BODY.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function ellipsoid(
  material: Material,
  size: [number, number, number],
  at: [number, number, number],
) {
  const mesh = makeMesh(new SphereGeometry(1, 32, 20), material, { castShadow: false });
  mesh.scale.set(...size);
  mesh.position.set(...at);
  return mesh;
}

/** Paint on the round head: a spherical cap of `radius` across, centred on `normal`. */
function paint(
  material: Material,
  radius: number,
  center: Vector3,
  headRadius: number,
  lift: number,
  normal: Vector3,
) {
  const sphere = headRadius * (1 + lift);
  const cap = makeMesh(
    new SphereGeometry(sphere, 24, 6, 0, Math.PI * 2, 0, radius / sphere),
    material,
    { castShadow: false },
  );
  cap.position.copy(center);
  cap.quaternion.setFromUnitVectors(UP, normal);
  return cap;
}

/**
 * A yellow vinyl bath duck: a sculpted body with its tail up, wing bumps
 * moulded on the sides, a two-part orange bill and painted eyes with a
 * white glint.
 */
export function buildDuck(): Group {
  const group = new Group();
  const vinyl = new MeshPhysicalMaterial({
    color: '#f7c21d',
    roughness: 0.4,
    clearcoat: 0.25,
    clearcoatRoughness: 0.45,
    sheen: 0.3,
    sheenColor: '#fff2b8',
  });
  group.add(makeMesh(bodyGeometry(), vinyl));

  // Wings: soft bumps on each flank, lifting towards the tail.
  for (const side of [-1, 1]) {
    const wing = ellipsoid(vinyl, [0.007, 0.0145, 0.024], [side * 0.029, 0.03, -0.006]);
    wing.rotation.set(-0.35, side * 0.12, side * -0.08);
    group.add(wing);
  }

  // Neck and head.
  group.add(ellipsoid(vinyl, [0.0195, 0.018, 0.0195], [0, 0.049, 0.0135]));
  const head = new Vector3(0, 0.067, 0.016);
  const headRadius = 0.021;
  group.add(ellipsoid(vinyl, [headRadius, headRadius, headRadius], head.toArray()));

  // Bill: a broad upper half over a smaller lower one, a hairline apart.
  const bill = new MeshStandardMaterial({ color: '#f57b16', roughness: 0.42 });
  const upper = ellipsoid(bill, [0.0118, 0.0042, 0.0135], [0, 0.0628, 0.0385]);
  upper.rotation.x = -0.12;
  const lower = ellipsoid(bill, [0.0092, 0.0028, 0.0108], [0, 0.0573, 0.0362]);
  lower.rotation.x = 0.1;
  group.add(upper, lower);

  // Painted eyes: white, a black pupil looking forward, and a glint.
  const white = new MeshStandardMaterial({ color: '#f4f2ec', roughness: 0.35 });
  const black = new MeshStandardMaterial({ color: '#111113', roughness: 0.25 });
  for (const side of [-1, 1]) {
    const normal = new Vector3(side * 0.5, 0.38, 0.78).normalize();
    group.add(paint(white, 0.0046, head, headRadius, 0.003, normal));
    const pupilNormal = new Vector3(side * 0.44, 0.4, 0.8).normalize();
    group.add(paint(black, 0.0029, head, headRadius, 0.006, pupilNormal));
    const glintNormal = new Vector3(side * 0.42, 0.46, 0.78).normalize();
    group.add(paint(white, 0.0008, head, headRadius, 0.009, glintNormal));
  }
  return group;
}
