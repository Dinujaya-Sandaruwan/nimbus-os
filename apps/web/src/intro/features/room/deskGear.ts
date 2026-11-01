import {
  CircleGeometry,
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

import { lidTexture, smudgeTexture } from './propTextures';
import { type CanFlavour, spinnerLabelTexture } from './spinnerCan';

/**
 * Radius and height of a slim 250 ml can's aluminium (53 mm across, 134 mm
 * tall), from the domed base up through the stand ring, the straight wall,
 * the short necked shoulder and the rolled rim, down into the recessed lid.
 */
const CAN_PROFILE: [number, number][] = [
  [0, 0.004],
  [0.016, 0.0026],
  [0.0205, 0.0004],
  [0.0214, 0],
  [0.0226, 0.0008],
  [0.0252, 0.005],
  [0.0264, 0.0105],
  [0.0265, 0.013],
  [0.0265, 0.118],
  [0.0262, 0.1215],
  [0.025, 0.1265],
  [0.024, 0.1305],
  [0.0239, 0.1318],
  [0.0246, 0.1328],
  [0.0244, 0.1338],
  [0.0234, 0.134],
  [0.0227, 0.133],
  [0.0223, 0.13],
  [0.0218, 0.1294],
  [0, 0.1294],
];

/** An energy drink can, printed wall over spun aluminium, with its ring pull. */
/** A Spinner can (the Sri Lankan caffeinated drink) in the given flavour. */
export function can(flavour: CanFlavour): Group {
  const group = new Group();
  const aluminium = new MeshStandardMaterial({
    color: '#a2a6ad',
    roughness: 0.42,
    metalness: 1,
    envMapIntensity: 0.65,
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
        // Starting the wrap at the back puts the middle of the label at the front.
        new CylinderGeometry(0.0266, 0.0266, 0.105, 64, 1, true, Math.PI),
        new MeshStandardMaterial({
          map: spinnerLabelTexture(flavour),
          metalness: 0.5,
          roughness: 0.3,
        }),
      ),
      0,
      0.0655,
      0,
    ),
  );
  // The lid panel: turned aluminium, matte with fine rings and a raised bead,
  // laid over the lathe's flat bottom of the recess.
  const lidMap = lidTexture();
  group.add(
    place(
      makeMesh(
        new CircleGeometry(0.0218, 64).rotateX(-Math.PI / 2),
        new MeshStandardMaterial({
          color: '#aeb2b8',
          metalness: 1,
          roughness: 1,
          roughnessMap: lidMap,
          bumpMap: lidMap,
          bumpScale: 0.6,
          envMapIntensity: 0.6,
        }),
        { castShadow: false },
      ),
      0,
      0.12948,
      0,
    ),
  );
  // Ring pull, riveted near the middle of the lid and lying towards the rim.
  const tab = metal('#c2c6cc', 0.36);
  group.add(
    place(box(0.008, 0.0007, 0.008, tab, { radius: 0.0025, castShadow: false }), 0, 0.13, 0),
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
      0.1301,
      0.0095,
    ),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.0022, 0.0022, 0.0008, 16), tab, { castShadow: false }),
      0,
      0.1303,
      0,
    ),
  );
  // The scored mouth the tab pushes open.
  group.add(
    place(
      box(0.011, 0.0002, 0.013, metal('#8c9097', 0.4), { radius: 0.004, castShadow: false }),
      0,
      0.1295,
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
 * A phone put down face-first: frosted, finger-marked back glass in a satin
 * aluminium rim with antenna breaks, a raised camera plateau with three
 * coated lenses, a flash and a sensor, and a USB-C port between grilles.
 */
export function phone(): Group {
  const group = new Group();
  const width = 0.0715;
  const length = 0.147;
  const thickness = 0.0078;
  const rim = metal('#9a9ea4', 0.28);
  // Frosted glass goes glossy where greasy fingers have held it.
  const prints = smudgeTexture(width, length, 0.62, 0.1, 31, 13);
  const back = new MeshPhysicalMaterial({
    color: '#4f5b56',
    roughness: 1,
    roughnessMap: prints,
    clearcoat: 0.6,
    clearcoatRoughness: 1,
    clearcoatRoughnessMap: prints,
  });
  // Caps are the back glass (and the screen, underneath); the sides are the rim.
  group.add(makeMesh(slab(width, length, thickness, 0.011, 0.0012), [back, rim]));

  // Camera plateau in the top-left corner, in the same glass but polished.
  const size = 0.032;
  // Polished, so a smeared print shows on it as a dull patch.
  const plateau = new MeshPhysicalMaterial({
    color: '#56625d',
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 1,
    clearcoatRoughnessMap: smudgeTexture(size, size, 0.1, 0.34, 7, 3),
  });
  const corner = new Group();
  corner.add(makeMesh(slab(size, size, 0.0014, 0.0075, 0.0004), plateau));
  const ring = metal('#b8bcc2', 0.22);
  const lensGlass = new MeshPhysicalMaterial({
    color: '#05060a',
    roughness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
  });
  // The coated front element seen through the cover glass, catching a
  // faint violet-green bloom as real lens coatings do.
  const element = new MeshPhysicalMaterial({
    color: '#0a0d18',
    roughness: 0.05,
    iridescence: 0.7,
    iridescenceIOR: 1.8,
    iridescenceThicknessRange: [250, 480],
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
        0.0027,
        z,
      ),
    );
    const dome = makeMesh(
      new SphereGeometry(0.0028, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      element,
      { castShadow: false },
    );
    dome.scale.y = 0.18;
    corner.add(place(dome, x, 0.0029, z));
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
        -width / 2 - 0.0013,
        thickness / 2,
        z,
      ),
    );
  }
  group.add(
    place(
      box(0.0012, 0.0028, 0.016, rim, { radius: 0.0005, castShadow: false }),
      width / 2 + 0.0013,
      thickness / 2,
      -0.022,
    ),
  );

  // The rim's bevel stands out past the glass; its flat wall is `wall` out.
  const wall = 0.0012;
  const portY = 0.0031;
  const end = length / 2 + wall;
  const hole = new MeshStandardMaterial({ color: '#0b0b0d', roughness: 0.8 });
  // USB-C port with a speaker grille drilled either side of it.
  group.add(
    place(
      box(0.0092, 0.0032, 0.0008, hole, { radius: 0.0003, castShadow: false }),
      0,
      portY,
      end - 0.0002,
    ),
  );
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      group.add(
        place(
          makeMesh(new CylinderGeometry(0.0006, 0.0006, 0.0008, 10).rotateX(Math.PI / 2), hole, {
            castShadow: false,
          }),
          side * (0.0095 + i * 0.0027),
          portY,
          end - 0.0002,
        ),
      );
    }
  }
  // Plastic antenna breaks across the aluminium rim near each corner.
  const band = new MeshStandardMaterial({ color: '#5e6267', roughness: 0.55 });
  const flat = thickness - wall * 2;
  for (const side of [-1, 1]) {
    for (const z of [-1, 1]) {
      group.add(
        place(
          box(0.0004, flat, 0.0011, band, { castShadow: false }),
          side * (width / 2 + wall - 0.0001),
          thickness / 2,
          z * (length / 2 - 0.013),
        ),
        place(
          box(0.0011, flat, 0.0004, band, { castShadow: false }),
          side * 0.024,
          thickness / 2,
          z * (end - 0.0001),
        ),
      );
    }
  }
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
