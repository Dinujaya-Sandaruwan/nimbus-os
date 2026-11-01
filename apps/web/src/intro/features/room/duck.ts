import {
  Group,
  type Material,
  MeshPhysicalMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';

import { ellipsoid, pitch, sdfGeometry, smax, smin } from './sdfMesh';

const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, 1);

/** Centre and radius of the round head; the beak points to +z. */
const HEAD = new Vector3(0, 0.067, 0.016);
const HEAD_RADIUS = 0.021;

/**
 * The duck's vinyl in one moulding: an egg of a body standing on a flat base,
 * its back sweeping up into a tail, the neck and head rising out of the
 * chest with soft fillets, and the wings pressed into the flanks as relief.
 */
function vinylField(x: number, y: number, z: number): number {
  let d = ellipsoid(x, y - 0.02, z + 0.002, 0.034, 0.029, 0.042);
  // The tail: a short, pointed lobe swept up and back.
  const [ty, tz] = pitch(y - 0.041, z + 0.034, -0.7);
  d = smin(d, ellipsoid(x, ty, tz, 0.0145, 0.011, 0.022), 0.016);
  // Wings, a few millimetres proud, their tips lifting towards the tail.
  for (const side of [-1, 1]) {
    const [wy, wz] = pitch(y - 0.029, z + 0.008, -0.32);
    d = smin(d, ellipsoid(x - side * 0.0272, wy, wz, 0.0072, 0.0128, 0.0235), 0.005);
  }
  // The neck rises out of the chest and runs into the head without a joint.
  d = smin(d, ellipsoid(x, y - 0.047, z - 0.012, 0.0195, 0.016, 0.019), 0.012);
  d = smin(d, Math.hypot(x - HEAD.x, y - HEAD.y, z - HEAD.z) - HEAD_RADIUS, 0.01);
  // Flat base, its edge rounded over as a moulding is.
  return smax(d, -y, 0.004);
}

/**
 * The bill: a thick upper half over a smaller lower one, both tipping up a
 * little at the end, the mouth a crease between them, and two pinprick
 * nostrils near its root.
 */
function billField(x: number, y: number, z: number): number {
  const along = Math.max(0, z - 0.036);
  const lift = 6 * along * along;
  // Wider and flatter towards the tip, like a real duck's.
  const spread = 1 + along * 10;
  const upper = ellipsoid(x / spread, y - 0.0612 - lift, z - 0.0392, 0.0122, 0.0049, 0.0138);
  const lower = ellipsoid(x / spread, y - 0.0562 - lift * 0.6, z - 0.0352, 0.0088, 0.0034, 0.0105);
  // The upper half overhangs the lower, leaving a crease for the mouth.
  let d = smin(upper, lower, 0.0018);
  for (const side of [-1, 1]) {
    const nostril = Math.hypot(x - side * 0.0034, y - 0.0668, z - 0.0425) - 0.0007;
    d = smax(d, -nostril, 0.0003);
  }
  return d;
}

/** A disc of paint on the head, a spherical cap round `normal`. */
function paint(material: Material, radius: number, normal: Vector3, lift: number) {
  const sphere = HEAD_RADIUS + lift;
  const cap = makeMesh(
    new SphereGeometry(sphere, 24, 6, 0, Math.PI * 2, 0, radius / sphere),
    material,
    { castShadow: false },
  );
  cap.position.copy(HEAD);
  cap.quaternion.setFromUnitVectors(UP, normal);
  return cap;
}

/**
 * A painted eye: a white disc with a domed, glossy black pupil standing a
 * millimetre proud of it, and a fleck of white paint on the dome.
 */
function eye(side: -1 | 1, white: Material, black: Material) {
  const group = new Group();
  const normal = new Vector3(side * 0.5, 0.38, 0.78).normalize();
  group.add(paint(white, 0.0049, normal, 0.00025));

  const pupilNormal = new Vector3(side * 0.47, 0.4, 0.79).normalize();
  const dome = new Group();
  dome.position.copy(HEAD).addScaledVector(pupilNormal, HEAD_RADIUS - 0.0003);
  dome.quaternion.copy(new Quaternion().setFromUnitVectors(FORWARD, pupilNormal));
  const a = 0.0031;
  const c = 0.0013;
  const pupil = makeMesh(new SphereGeometry(1, 24, 16), black, { castShadow: false });
  pupil.scale.set(a, a * 1.08, c);
  dome.add(pupil);
  // The glint, painted high on the dome towards the beak.
  const gx = side * -0.0008;
  const gy = 0.0012;
  const gz = c * Math.sqrt(1 - (gx * gx + gy * gy) / (a * a));
  const glint = makeMesh(new SphereGeometry(1, 12, 8), white, { castShadow: false });
  glint.scale.set(0.00062, 0.00056, 0.00018);
  glint.position.set(gx, gy, gz - 0.00005);
  dome.add(glint);
  group.add(dome);
  return group;
}

/**
 * A yellow vinyl bath duck, moulded in one piece: body, tail, wings, neck
 * and head blend into each other, with a thick two-part orange bill and
 * painted, slightly domed eyes.
 */
export function buildDuck(): Group {
  const group = new Group();
  const vinyl = new MeshPhysicalMaterial({
    color: '#f5bf1f',
    roughness: 0.46,
    clearcoat: 0.2,
    clearcoatRoughness: 0.5,
    sheen: 0.25,
    sheenColor: '#fff2b8',
  });
  group.add(
    makeMesh(
      sdfGeometry(vinylField, new Vector3(0, 0.042, 0), {
        reach: 0.08,
        widthSegments: 224,
        heightSegments: 168,
      }),
      vinyl,
    ),
  );

  const bill = new MeshPhysicalMaterial({
    color: '#f27a1d',
    roughness: 0.42,
    clearcoat: 0.2,
    clearcoatRoughness: 0.5,
  });
  group.add(
    makeMesh(
      sdfGeometry(billField, new Vector3(0, 0.0595, 0.04), {
        reach: 0.03,
        widthSegments: 128,
        heightSegments: 96,
      }),
      bill,
      { castShadow: false },
    ),
  );

  const white = new MeshPhysicalMaterial({ color: '#f4f2ec', roughness: 0.4, clearcoat: 0.3 });
  const black = new MeshPhysicalMaterial({
    color: '#0e0e10',
    roughness: 0.3,
    clearcoat: 0.8,
    clearcoatRoughness: 0.15,
  });
  group.add(eye(-1, white, black), eye(1, white, black));
  return group;
}
