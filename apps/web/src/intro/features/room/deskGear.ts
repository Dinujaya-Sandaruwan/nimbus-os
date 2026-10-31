import {
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Group,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';

import { metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { canTexture } from './propTextures';

/** Half the width and height of an over-ear cup, which is oval like an ear. */
const CUP = { halfWidth: 0.036, halfHeight: 0.047, depth: 0.024 };
/** Distance from the middle of the headband to each cup's centre. */
const CUP_X = 0.09;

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
 * One ear cup swivelled flat, as headphones are put down on a desk: the
 * cushion faces -z, the domed back plate +z.
 */
function earCup(side: -1 | 1, shell: MeshStandardMaterial, trim: MeshStandardMaterial) {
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
  const leather = new MeshStandardMaterial({ color: '#19191c', roughness: 0.5 });
  const cushion = makeMesh(ovalRing(0.3, 0.83, 0.03), leather);
  cushion.position.z = -CUP.depth / 2 - 0.007;
  cup.add(cushion);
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

/** Closed-back over-ear headphones as worn: cushions facing each other. */
function headphones(): Group {
  const group = new Group();
  const shell = new MeshStandardMaterial({ color: '#1d1e22', roughness: 0.62 });
  const trim = metal('#8a8e96', 0.38);

  const cupY = -0.04;
  for (const side of [-1, 1] as const) {
    const cup = earCup(side, shell, trim);
    // Turn the cup so its cushion faces the other one, toed in a little.
    cup.rotation.y = side * (Math.PI / 2 + 0.06);
    cup.position.set(side * CUP_X, cupY, 0);
    group.add(cup);
    // Sliding steel extender from the yoke's swivel up into the band.
    const top = cupY + CUP.halfHeight + 0.006;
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
  const pad = makeMesh(
    new TorusGeometry(CUP_X - 0.009, 0.0055, 12, 64, Math.PI * 0.78),
    new MeshStandardMaterial({ color: '#141416', roughness: 0.48 }),
  );
  pad.rotation.z = Math.PI * 0.11;
  pad.scale.z = 2.5;
  band.add(pad);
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
 * Radius and height of a 500 ml can's aluminium, from the domed base up
 * through the stand ring, the straight wall, the necked shoulder and the
 * rolled rim, down into the recessed lid.
 */
const CAN_PROFILE: [number, number][] = [
  [0, 0.0045],
  [0.02, 0.0028],
  [0.0252, 0.0004],
  [0.0262, 0],
  [0.0275, 0.0008],
  [0.031, 0.006],
  [0.0329, 0.013],
  [0.033, 0.016],
  [0.033, 0.146],
  [0.0326, 0.151],
  [0.0305, 0.157],
  [0.0287, 0.1625],
  [0.0286, 0.1665],
  [0.0293, 0.1677],
  [0.0291, 0.1688],
  [0.028, 0.169],
  [0.0272, 0.1678],
  [0.0268, 0.1638],
  [0.0262, 0.1632],
  [0, 0.1632],
];

/** An energy drink can, printed wall over spun aluminium, with its ring pull. */
export function can(base: string, accent: string, name: string): Group {
  const group = new Group();
  const aluminium = new MeshStandardMaterial({
    color: '#a2a6ad',
    roughness: 0.3,
    metalness: 1,
    envMapIntensity: 0.8,
  });
  group.add(
    makeMesh(
      new LatheGeometry(
        CAN_PROFILE.map(([r, y]) => new Vector2(r, y)),
        48,
      ),
      aluminium,
    ),
  );
  // Printed wall: lacquered ink over the metal, so it keeps a little shine.
  group.add(
    place(
      makeMesh(
        new CylinderGeometry(0.0331, 0.0331, 0.128, 48, 1, true),
        new MeshStandardMaterial({
          map: canTexture(base, accent, name),
          metalness: 0.5,
          roughness: 0.3,
        }),
      ),
      0,
      0.081,
      0,
    ),
  );
  // Ring pull, riveted near the middle of the lid and lying towards the rim.
  const tab = metal('#b4b8bf', 0.32);
  group.add(
    place(box(0.008, 0.0007, 0.008, tab, { radius: 0.0025, castShadow: false }), 0, 0.1638, 0),
  );
  // The finger ring of the tab: a flat stadium-shaped loop.
  group.add(
    place(
      makeMesh(
        new TorusGeometry(1, 0.3, 6, 28).rotateX(Math.PI / 2).scale(0.0058, 0.0012, 0.0085),
        tab,
        { castShadow: false },
      ),
      0,
      0.1639,
      0.0095,
    ),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.0022, 0.0022, 0.0008, 16), tab, { castShadow: false }),
      0,
      0.1641,
      0,
    ),
  );
  // The scored mouth the tab pushes open.
  group.add(
    place(
      box(0.011, 0.0002, 0.013, metal('#8c9097', 0.4), { radius: 0.004, castShadow: false }),
      0,
      0.1633,
      -0.012,
    ),
  );
  return group;
}

/** A rectangle with round corners, centred on the origin. */
function roundedRect(width: number, height: number, radius: number): Shape {
  const x = -width / 2;
  const y = -height / 2;
  const shape = new Shape();
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius);
  shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius);
  shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/** A flat slab with round corners and softened edges, lying on its face. */
export function slab(
  width: number,
  depth: number,
  thickness: number,
  radius: number,
  bevel: number,
) {
  const geometry = new ExtrudeGeometry(roundedRect(width, depth, radius), {
    depth: thickness - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Extruded along z; stand it on the desk with its far edge towards -z.
  geometry.rotateX(-Math.PI / 2).translate(0, bevel, 0);
  return geometry;
}

/**
 * A phone put down face-first: frosted back glass in a satin aluminium rim,
 * a raised camera plateau with three ringed lenses, a flash and a sensor.
 */
export function phone(): Group {
  const group = new Group();
  const width = 0.0715;
  const length = 0.147;
  const thickness = 0.0078;
  const rim = metal('#9a9ea4', 0.28);
  const back = new MeshPhysicalMaterial({
    color: '#4f5b56',
    roughness: 0.42,
    clearcoat: 0.4,
    clearcoatRoughness: 0.5,
  });
  // Caps are the back glass (and the screen, underneath); the sides are the rim.
  group.add(makeMesh(slab(width, length, thickness, 0.011, 0.0012), [back, rim]));

  // Camera plateau in the top-left corner, in the same glass but polished.
  const plateau = new MeshPhysicalMaterial({ color: '#56625d', roughness: 0.12, clearcoat: 1 });
  const size = 0.032;
  const corner = new Group();
  corner.add(makeMesh(slab(size, size, 0.0014, 0.0075, 0.0004), plateau));
  const ring = metal('#b8bcc2', 0.22);
  const lensGlass = new MeshPhysicalMaterial({
    color: '#05060a',
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  });
  for (const [x, z] of [
    [-0.0075, -0.0075],
    [-0.0075, 0.0075],
    [0.0075, 0],
  ] as const) {
    corner.add(
      place(
        makeMesh(new CylinderGeometry(0.0062, 0.0064, 0.0016, 32), ring, { castShadow: false }),
        x,
        0.0022,
        z,
      ),
    );
    corner.add(
      place(
        makeMesh(new CylinderGeometry(0.0046, 0.0046, 0.0004, 32), lensGlass, {
          castShadow: false,
        }),
        x,
        0.0031,
        z,
      ),
    );
  }
  corner.add(
    place(
      makeMesh(
        new CylinderGeometry(0.0021, 0.0021, 0.0003, 20),
        new MeshStandardMaterial({ color: '#e9dfc8', roughness: 0.3 }),
        { castShadow: false },
      ),
      0.0085,
      0.0015,
      -0.0098,
    ),
  );
  corner.add(
    place(
      makeMesh(new CylinderGeometry(0.0018, 0.0018, 0.0003, 20), lensGlass, { castShadow: false }),
      0.0085,
      0.0015,
      0.0098,
    ),
  );
  corner.position.set(-width / 2 + size / 2 + 0.004, thickness, -length / 2 + size / 2 + 0.004);
  group.add(corner);

  // Side buttons proud of the rim.
  for (const [z, size] of [
    [-0.03, 0.009],
    [-0.016, 0.009],
  ] as const) {
    group.add(
      place(
        box(0.0012, 0.0028, size, rim, { radius: 0.0005, castShadow: false }),
        -width / 2 - 0.0002,
        thickness / 2,
        z,
      ),
    );
  }
  group.add(
    place(
      box(0.0012, 0.0028, 0.016, rim, { radius: 0.0005, castShadow: false }),
      width / 2 + 0.0002,
      thickness / 2,
      -0.022,
    ),
  );
  return group;
}

/** Speckled cream stoneware with a line of code printed round it. */
function mugTexture() {
  const width = 1024;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#e6dfd0';
  ctx.fillRect(0, 0, width, height);
  // Iron speckle that shows through the glaze on real stoneware.
  const rng = createRng(19);
  for (let i = 0; i < 2600; i++) {
    const r = 0.4 + rng() * 1.3;
    ctx.fillStyle = `rgba(${70 + rng() * 40}, ${50 + rng() * 25}, 35, ${0.25 + rng() * 0.45})`;
    ctx.beginPath();
    ctx.arc(rng() * width, rng() * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#2b2a2c';
  ctx.font = '500 40px "JetBrains Mono Variable", monospace';
  ctx.textAlign = 'center';
  // Centred on the seam (u = 0, the mug's +z side), so drawn at both ends to wrap.
  for (const x of [0, width]) {
    ctx.fillText('while (awake) {', x, 112);
    ctx.fillText('  coffee++;    ', x, 160);
    ctx.fillText('}              ', x, 208);
  }
  return canvasTexture(canvas);
}

/** Radius and height of the mug's thrown body: foot ring, wall, rolled lip and the inside. */
const MUG_PROFILE: [number, number][] = [
  [0, 0.0025],
  [0.031, 0.0025],
  [0.0335, 0],
  [0.0365, 0],
  [0.0385, 0.003],
  [0.0398, 0.012],
  [0.0404, 0.088],
  [0.0402, 0.0935],
  [0.0392, 0.0955],
  [0.0378, 0.0952],
  [0.0368, 0.0925],
  [0.0362, 0.012],
  [0.033, 0.0075],
  [0, 0.007],
];

/** A stoneware mug of coffee, its handle turned towards the room. */
export function mug(): Group {
  const group = new Group();
  const glaze = new MeshPhysicalMaterial({
    color: '#e6dfd0',
    roughness: 0.34,
    clearcoat: 0.6,
    clearcoatRoughness: 0.25,
  });
  group.add(
    makeMesh(
      new LatheGeometry(
        MUG_PROFILE.map(([r, y]) => new Vector2(r, y)),
        64,
      ),
      glaze,
    ),
  );
  group.add(
    place(
      makeMesh(
        new CylinderGeometry(0.04045, 0.04005, 0.07, 64, 1, true),
        new MeshPhysicalMaterial({
          map: mugTexture(),
          roughness: 0.34,
          clearcoat: 0.6,
          clearcoatRoughness: 0.25,
        }),
        { castShadow: false },
      ),
      0,
      0.05,
      0,
    ),
  );
  // Coffee, half drunk, with a ring of crema where it meets the wall.
  group.add(
    place(
      makeMesh(
        new CylinderGeometry(0.0361, 0.0361, 0.001, 48),
        new MeshPhysicalMaterial({ color: '#1f1209', roughness: 0.12, clearcoat: 1 }),
        { castShadow: false },
      ),
      0,
      0.066,
      0,
    ),
  );
  const crema = makeMesh(
    new TorusGeometry(0.0352, 0.0012, 6, 48).rotateX(Math.PI / 2),
    new MeshStandardMaterial({ color: '#7a5233', roughness: 0.5 }),
    { castShadow: false },
  );
  crema.position.y = 0.0666;
  group.add(crema);
  // A dried tide mark a little above the coffee.
  const tide = makeMesh(
    new CylinderGeometry(0.03615, 0.03615, 0.004, 48, 1, true),
    new MeshStandardMaterial({
      color: '#8a6b4e',
      roughness: 0.5,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
    { castShadow: false, receiveShadow: false },
  );
  tide.position.y = 0.072;
  group.add(tide);

  // A D-shaped handle pulled from the wall, flattened like a pulled strap.
  const handle = tube(
    [
      new Vector3(0.036, 0.08, 0),
      new Vector3(0.05, 0.083, 0),
      new Vector3(0.0625, 0.074, 0),
      new Vector3(0.0645, 0.054, 0),
      new Vector3(0.058, 0.032, 0),
      new Vector3(0.047, 0.023, 0),
      new Vector3(0.036, 0.022, 0),
    ],
    0.0058,
    glaze,
    { segments: 48, radialSegments: 12 },
  );
  handle.scale.z = 1.45;
  group.add(handle);
  return group;
}
