import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  type Material,
  MeshStandardMaterial,
  TorusGeometry,
  Vector3,
} from 'three';

import { DESK, ROOM } from '@/intro/shared/layout';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';

import { bagPanel, frontPanel, meshPanel, pocketPanel, webbingMaps } from './backpackFabric';
import { smoothstep, softBox } from './chairParts';

const BODY = { width: 0.3, height: 0.44, depth: 0.17 };
const RADIUS = 0.05;
/** How far the pack leans back against the wall. */
const LEAN = -0.1;

/**
 * The main compartment, centred on the origin. Half packed and dropped: the
 * weight has settled into a squat, wrinkled base, the empty top has slumped
 * forward and over to the right, and the front bulges over whatever is inside.
 */
function bodyDeform(p: Vector3): void {
  const halfW = BODY.width / 2;
  const halfD = BODY.depth / 2;
  const t = MathUtils.clamp((p.y + BODY.height / 2) / BODY.height, 0, 1);
  const settle = 1 - smoothstep(0, 0.3, t);
  p.x *= 1 - 0.16 * smoothstep(0.7, 1, t) + 0.05 * settle;
  p.z *= 1 - 0.3 * smoothstep(0.65, 1, t) + 0.07 * settle;
  if (p.z > 0) {
    const across = Math.min(1, Math.abs(p.x) / halfW);
    // A lumpy bulge, fuller low on the left where the books sit.
    p.z += 0.018 * Math.sin(Math.PI * t) * (1 - across * across);
    p.z += 0.007 * Math.exp(-(((p.x + 0.05) / 0.07) ** 2) - ((t - 0.32) / 0.14) ** 2);
    p.z += 0.0022 * Math.sin(p.y * 70 + p.x * 25) * smoothstep(0.2, 0.5, t);
  }
  // Compression folds radiating up from the base where the fabric has bunched.
  const fold = 0.0034 * settle;
  if (p.z > 0) p.z += fold * Math.sin((p.x * 0.8 + p.y) * 95 + 0.6);
  if (Math.abs(p.x) > halfW * 0.8) p.x += Math.sign(p.x) * fold * Math.sin((p.z - p.y) * 90);
  // The unpacked top sags forward and down, more on the right.
  const top = smoothstep(0.6, 1, t);
  p.y -= top * ((p.z / halfD + 1) / 2) * (0.012 + 0.012 * (0.5 + p.x / BODY.width));
  p.x += 0.012 * t * t;
  p.x += Math.sign(p.x) * 0.0025 * Math.sin(p.y * 48) * smoothstep(0.15, 0.4, t);
}

/** A point on the deformed body, from undeformed coordinates with y measured up from the base. */
function onBody(x: number, y: number, z: number): Vector3 {
  const p = new Vector3(x, y - BODY.height / 2, z);
  bodyDeform(p);
  p.y += BODY.height / 2;
  return p;
}

/**
 * Piping along a seam: the cord sewn into the edge where the front (or back)
 * panel meets the gusset, following the rounded corner at 45 degrees.
 */
function pipingPath(sz: number): Vector3[] {
  const c = Math.SQRT1_2;
  const core = { x: BODY.width / 2 - RADIUS, y: BODY.height / 2 - RADIUS };
  const zc = (BODY.depth / 2 - RADIUS + RADIUS * c) * sz;
  const points: Vector3[] = [];
  const at = (x: number, y: number) => {
    const p = new Vector3(x, y, zc);
    bodyDeform(p);
    p.y += BODY.height / 2;
    points.push(p);
  };
  const reach = core.x + RADIUS * c;
  for (let y = -BODY.height / 2 + 0.02; y < core.y; y += 0.02) at(-reach, y);
  for (let a = 0; a <= 8; a++) {
    const angle = Math.PI - (a / 8) * (Math.PI / 2);
    at(-core.x + Math.cos(angle) * RADIUS * c, core.y + Math.sin(angle) * RADIUS * c);
  }
  for (let x = -core.x + 0.02; x < core.x; x += 0.02) at(x, core.y + RADIUS * c);
  for (let a = 0; a <= 8; a++) {
    const angle = Math.PI / 2 - (a / 8) * (Math.PI / 2);
    at(core.x + Math.cos(angle) * RADIUS * c, core.y + Math.sin(angle) * RADIUS * c);
  }
  for (let y = core.y - 0.02; y > -BODY.height / 2 + 0.02; y -= 0.02) at(reach, y);
  return points;
}

/** The pillow cross-section of a padded strap: a rounded slab, fuller than a box. */
const PROFILE = Array.from({ length: 16 }, (_, k) => {
  const a = -Math.PI / 2 + (k / 16) * Math.PI * 2;
  const s = Math.cos(a);
  const n = Math.sin(a);
  return [Math.sign(s) * Math.abs(s) ** (2 / 3), Math.sign(n) * Math.abs(n) ** (2 / 3)] as const;
});

interface Frame {
  point: Vector3;
  tangent: Vector3;
  side: Vector3;
  normal: Vector3;
}

interface StrapSpec {
  points: Vector3[];
  /** The direction the strap's broad face turns towards (can change along it). */
  facing: (p: Vector3) => Vector3;
  width: number;
  thickness: number;
  /** Share of the length that is foam padded; past it the strap is plain webbing. */
  padded: number;
}

/**
 * A shoulder strap swept along a curve: a foam-padded band with a pillowed
 * cross-section that narrows into thin webbing for the adjuster. Two
 * material groups: 0 padding, 1 webbing. UVs run u along the strap in
 * lengths of 0.3 m and v round the profile.
 */
function strap(spec: StrapSpec): { geometry: BufferGeometry; frame: (u: number) => Frame } {
  const curve = new CatmullRomCurve3(spec.points, false, 'catmullrom', 0.4);
  const length = curve.getLength();
  const steps = 120;
  const ring = PROFILE.length + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const frame = (u: number): Frame => {
    const point = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u);
    const side = new Vector3().crossVectors(tangent, spec.facing(point)).normalize();
    const normal = new Vector3().crossVectors(side, tangent).normalize();
    return { point, tangent, side, normal };
  };
  const split = spec.padded > 0 ? Math.round(Math.min(1, spec.padded + 0.02) * steps) : 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const { point, side, normal } = frame(u);
    const web = smoothstep(spec.padded, spec.padded + 0.03, u);
    // The foam tapers into its stitched ends.
    const ends = Math.min(1, u / 0.04, (spec.padded + 0.01 - u) / 0.04);
    const width = MathUtils.lerp(spec.width * (0.85 + 0.15 * Math.max(ends, 0)), 0.025, web);
    const thickness = MathUtils.lerp(spec.thickness * (0.5 + 0.5 * Math.max(ends, 0)), 0.002, web);
    for (let k = 0; k < ring; k++) {
      const [s, n] = PROFILE[k % PROFILE.length] ?? [0, 0];
      positions.push(
        point.x + side.x * s * (width / 2) + normal.x * n * (thickness / 2),
        point.y + side.y * s * (width / 2) + normal.y * n * (thickness / 2),
        point.z + side.z * s * (width / 2) + normal.z * n * (thickness / 2),
      );
      uvs.push((u * length) / 0.3, k / PROFILE.length);
    }
    if (i < steps) {
      for (let k = 0; k < PROFILE.length; k++) {
        const a = i * ring + k;
        indices.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const perStep = PROFILE.length * 6;
  geometry.addGroup(0, split * perStep, 0);
  geometry.addGroup(split * perStep, (steps - split) * perStep, 1);
  geometry.computeVertexNormals();
  return { geometry, frame };
}

/**
 * The ladder-lock buckle where padding meets webbing, and the loose webbing
 * tail pulled through it, lying back along the strap.
 */
function adjuster(at: Frame, plastic: Material, webbing: Material[], floor: boolean): Group {
  const group = new Group();
  const buckle = box(0.034, 0.006, 0.022, plastic, { radius: 0.0015 });
  buckle.position.copy(at.point).addScaledVector(at.normal, 0.002);
  buckle.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(at.side, at.normal, at.tangent));
  group.add(buckle);
  const lift = (v: Vector3) => (floor ? v.setY(Math.max(v.y, 0.004)) : v);
  const tail = strap({
    points: [0, 0.03, 0.06, 0.09].map((d, i) =>
      lift(
        at.point
          .clone()
          .addScaledVector(at.tangent, -d)
          .addScaledVector(at.side, 0.004 + i * 0.006)
          .addScaledVector(at.normal, 0.006 - i * 0.0012),
      ),
    ),
    facing: () => at.normal,
    width: 0.025,
    thickness: 0.002,
    padded: 0,
  });
  group.add(makeMesh(tail.geometry, webbing));
  return group;
}

/** A zip slider and its pull: a ring, a loop of cord and a rubberised tab. */
function pull(rubber: Material, metal: Material, cord: Material): Group {
  const group = new Group();
  group.add(place(box(0.011, 0.007, 0.0045, metal, { radius: 0.0014 }), 0, 0.002, 0));
  group.add(place(makeMesh(new TorusGeometry(0.0032, 0.0008, 6, 14), metal), 0, -0.003, 0));
  for (const side of [-1, 1]) {
    group.add(
      tube(
        [new Vector3(side * 0.0012, -0.005, 0), new Vector3(side * 0.0018, -0.015, 0.0006)],
        0.0009,
        cord,
        { segments: 4, radialSegments: 5 },
      ),
    );
  }
  group.add(place(box(0.009, 0.022, 0.0036, rubber, { radius: 0.0015 }), 0, -0.026, 0.0006));
  return group;
}

/**
 * A backpack dropped against the wall between the desk and the bed, leaning
 * back, one shoulder strap flopped out on the floor.
 */
export function buildBackpack(): Group {
  const plain = new MeshStandardMaterial({ ...bagPanel(), roughness: 0.84 });
  const base = new MeshStandardMaterial({
    ...bagPanel(undefined, { fabric: '#1f2421', dust: 1.4, seed: 5 }),
    roughness: 0.88,
  });
  const front = new MeshStandardMaterial({ ...frontPanel(), roughness: 0.84 });
  const pocketFront = new MeshStandardMaterial({ ...pocketPanel(), roughness: 0.84 });
  const webbingTex = webbingMaps();
  const webbing = new MeshStandardMaterial({ ...webbingTex, roughness: 0.78 });
  // Shoulder straps are padded in the bag's own fabric, a shade darker from handling.
  const padding = new MeshStandardMaterial({
    ...bagPanel(undefined, { seed: 7, tile: true }),
    color: '#b9c0ba',
    roughness: 0.86,
  });
  const strapMaterials = [padding, webbing];
  const piping = new MeshStandardMaterial({ color: '#232a26', roughness: 0.7 });
  const rubber = new MeshStandardMaterial({ color: '#141515', roughness: 0.55 });
  const plastic = new MeshStandardMaterial({ color: '#121313', roughness: 0.5 });
  const gunmetal = new MeshStandardMaterial({ color: '#4a4c50', roughness: 0.38, metalness: 0.75 });
  const mesh = new MeshStandardMaterial({ ...meshPanel(), roughness: 0.95 });

  const pack = new Group();
  const body = makeMesh(
    softBox(BODY.width, BODY.height, BODY.depth, RADIUS, [28, 44, 16], bodyDeform),
    [plain, plain, plain, base, front, plain],
  );
  pack.add(place(body, 0, BODY.height / 2, 0));
  for (const sz of [1, -1]) {
    pack.add(tube(pipingPath(sz), 0.0026, piping, { segments: 140, radialSegments: 6 }));
  }

  // Front pocket, sitting on the body's bulge, a little skewed by the load behind it.
  const pocketY = 0.13;
  const pocketZ = onBody(0, pocketY, BODY.depth / 2).z;
  const pocket = makeMesh(
    softBox(0.24, 0.21, 0.05, 0.03, [16, 16, 6], (p) => {
      if (p.z > 0) {
        p.z += 0.012 * Math.max(0, 1 - (p.x / 0.12) ** 2) * Math.max(0, 1 - (p.y / 0.105) ** 2);
        p.z += 0.0018 * Math.sin(p.x * 60 + p.y * 30) * Math.max(0, 1 - (p.y / 0.105) ** 2);
      }
    }),
    [plain, plain, plain, base, pocketFront, plain],
  );
  pack.add(place(pocket, 0.002, pocketY, pocketZ + 0.014, [0, 0, -0.02]));
  pack.add(
    place(
      pull(rubber, gunmetal, webbing),
      0.085,
      pocketY + 0.068,
      pocketZ + 0.042,
      [0.15, 0, 0.12],
    ),
  );
  // The main zip's two pulls, parked together on the front just under the top.
  for (const [x, spin] of [
    [0.035, 0.12],
    [0.058, -0.1],
  ] as const) {
    const at = onBody(x, BODY.height - 0.03, BODY.depth / 2);
    pack.add(place(pull(rubber, gunmetal, webbing), at.x, at.y, at.z + 0.004, [-0.22, 0, spin]));
  }
  // Grab handle: webbing folded over and stitched, flopped forward.
  const handleL = onBody(-0.035, BODY.height - 0.006, -0.04);
  const handleR = onBody(0.035, BODY.height - 0.006, -0.04);
  const handle = strap({
    points: [
      handleL,
      handleL.clone().add(new Vector3(0.012, 0.02, 0.012)),
      handleR.clone().add(new Vector3(-0.012, 0.02, 0.016)),
      handleR,
    ],
    facing: () => new Vector3(0, 0.3, 1).normalize(),
    width: 0.025,
    thickness: 0.004,
    padded: 0,
  });
  pack.add(makeMesh(handle.geometry, strapMaterials));
  // Mesh bottle pocket on the right side, sagging empty.
  const bottle = makeMesh(
    softBox(0.03, 0.15, 0.12, 0.012, [3, 10, 10], (p) => {
      p.x -= 0.006 * Math.max(0, 1 - (p.z / 0.06) ** 2) * smoothstep(0.02, 0.075, p.y);
    }),
    [mesh, mesh, mesh, base, mesh, mesh],
  );
  pack.add(place(bottle, BODY.width / 2 + 0.01, 0.085, 0.005));

  // The strap still lying against the back panel.
  const backStrap = strap({
    points: [
      onBody(0.06, BODY.height - 0.04, -BODY.depth / 2).add(new Vector3(0, 0, -0.006)),
      new Vector3(0.08, 0.26, -0.118),
      new Vector3(0.1, 0.12, -0.114),
      new Vector3(0.12, 0.05, -0.1),
      new Vector3(0.13, 0.02, -0.09),
    ],
    facing: () => new Vector3(0, 0, -1),
    width: 0.06,
    thickness: 0.018,
    padded: 0.72,
  });
  pack.add(makeMesh(backStrap.geometry, strapMaterials));
  pack.add(adjuster(backStrap.frame(0.74), plastic, strapMaterials, false));
  pack.rotation.x = LEAN;

  const group = new Group();
  group.name = 'backpack';
  group.add(pack);
  // The other strap, slid off the top and over the side onto the floor.
  // Built in the untilted frame so its floor run lies on the floor.
  const lift = (p: Vector3) =>
    new Vector3(
      p.x,
      p.y * Math.cos(LEAN) - p.z * Math.sin(LEAN),
      p.y * Math.sin(LEAN) + p.z * Math.cos(LEAN),
    );
  const floorStrap = strap({
    points: [
      lift(onBody(-0.06, BODY.height - 0.04, -BODY.depth / 2).add(new Vector3(0, 0, -0.006))),
      lift(new Vector3(-0.12, BODY.height - 0.03, -0.06)),
      new Vector3(-0.162, 0.3, -0.07),
      new Vector3(-0.172, 0.17, -0.05),
      new Vector3(-0.185, 0.05, -0.03),
      new Vector3(-0.24, 0.01, 0.02),
      new Vector3(-0.315, 0.01, -0.03),
      new Vector3(-0.285, 0.006, -0.12),
      new Vector3(-0.16, 0.005, -0.125),
      lift(new Vector3(-0.11, 0.025, -0.09)),
    ],
    facing: (p) =>
      new Vector3(0, 1, 0).lerp(new Vector3(-1, 0.2, 0), smoothstep(0.018, 0.06, p.y)).normalize(),
    width: 0.06,
    thickness: 0.018,
    padded: 0.62,
  });
  group.add(makeMesh(floorStrap.geometry, strapMaterials));
  group.add(adjuster(floorStrap.frame(0.64), plastic, strapMaterials, true));

  // Back to the right-hand wall, between the end of the desk and the bed:
  // its top rests on the wall and its foot stands clear of the skirting.
  group.position.set(ROOM.maxX - 0.18, 0, DESK.frontZ + 0.75);
  group.rotation.y = -Math.PI / 2 + 0.3;
  return group;
}
