import {
  CylinderGeometry,
  BackSide,
  Group,
  LatheGeometry,
  PointLight,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  SpotLight,
  Vector2,
  Vector3,
} from 'three';

import { DESK, ROOM, SHELF } from '@/intro/shared/layout';
import { type Daylight, nightLamp } from '@/intro/shared/render/daylight';
import { glow, metal } from '@/intro/shared/render/materials';
import { box, makeMesh, place, rod } from '@/intro/shared/render/meshes';
import type { Quality } from '@/intro/shared/render/quality';

import { buildChair } from './chair';
import { lampDetails } from './lampParts';
import { woodMaps } from './textures';
import { deskTopMaps } from './woodSurfaces';

function buildDesk(): Group {
  const group = new Group();
  group.name = 'desk';
  const width = DESK.maxX - DESK.minX;
  const centerX = (DESK.minX + DESK.maxX) / 2;
  const centerZ = ROOM.backZ + DESK.depth / 2;

  // Turned a quarter so the grain runs the length of the top.
  const walnut = deskTopMaps(31);
  walnut.map.rotation = Math.PI / 2;
  walnut.roughnessMap.rotation = Math.PI / 2;
  walnut.normalMap.rotation = Math.PI / 2;
  // Satin lacquer: a thin clear coat over the open grain, glossier than the wood under it.
  const top = new MeshPhysicalMaterial({
    ...walnut,
    roughness: 1,
    envMapIntensity: 1.1,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });
  group.add(
    place(
      box(width, DESK.thickness, DESK.depth, top, { radius: 0.006 }),
      centerX,
      DESK.topY - DESK.thickness / 2,
      centerZ,
    ),
  );

  // Black steel frame: two A-legs joined by a rail.
  const steel = metal('#16171b', 0.5);
  for (const x of [DESK.minX + 0.08, DESK.maxX - 0.08]) {
    group.add(
      place(
        box(0.05, DESK.topY - DESK.thickness, 0.05, steel, { radius: 0.004 }),
        x,
        (DESK.topY - DESK.thickness) / 2,
        centerZ,
      ),
    );
    group.add(
      place(box(0.05, 0.03, DESK.depth - 0.06, steel, { radius: 0.004 }), x, 0.015, centerZ),
    );
    group.add(
      place(
        box(0.05, 0.03, DESK.depth - 0.06, steel, { radius: 0.004 }),
        x,
        DESK.topY - DESK.thickness - 0.015,
        centerZ,
      ),
    );
  }
  group.add(
    place(box(width - 0.2, 0.06, 0.02, steel), centerX, DESK.topY - 0.09, ROOM.backZ + 0.12),
  );
  return group;
}

/** Architect's lamp at the left end of the desk, lit at night. */
function buildLamp(quality: Quality): { group: Group; daylight: Daylight } {
  const group = new Group();
  group.name = 'lamp';
  const paint = new MeshStandardMaterial({ color: '#1b1c20', roughness: 0.35, metalness: 0.6 });

  const base = new Vector3(0.5, DESK.topY, -2.03);
  const pivot = base.clone().add(new Vector3(0, 0.035, 0));
  const elbow = new Vector3(0.55, 1.2, -2.0);
  const head = new Vector3(0.84, 1.2, -1.76);
  // Turned down beside the keyboard and back towards the wall rather than
  // square onto the keys: they sit in the edge of the pool, not its burning
  // centre, and the back of the cone draws a hard line on the wall.
  const aim = new Vector3(0.66, DESK.topY, -1.98);

  group.add(
    place(
      makeMesh(new CylinderGeometry(0.075, 0.08, 0.025, 32), paint),
      base.x,
      base.y + 0.0125,
      base.z,
    ),
  );
  group.add(
    place(makeMesh(new CylinderGeometry(0.018, 0.02, 0.03, 16), paint), pivot.x, pivot.y, pivot.z),
  );
  group.add(rod(pivot, elbow, 0.0065, paint));
  group.add(
    rod(
      pivot.clone().add(new Vector3(0.02, 0, 0)),
      elbow.clone().add(new Vector3(0.02, -0.02, 0)),
      0.003,
      paint,
    ),
  );
  group.add(rod(elbow, head, 0.0065, paint));
  group.add(
    rod(
      elbow.clone().add(new Vector3(0, 0.02, 0)),
      head.clone().add(new Vector3(0, 0.02, 0)),
      0.003,
      paint,
    ),
  );

  // Conical shade pointing at the keyboard.
  const shadeProfile = [
    new Vector2(0.012, 0),
    new Vector2(0.03, 0.01),
    new Vector2(0.045, 0.05),
    new Vector2(0.075, 0.12),
    new Vector2(0.078, 0.125),
  ];
  const shade = new Group();
  const shadeShape = new LatheGeometry(shadeProfile, 32);
  shade.add(
    makeMesh(
      shadeShape,
      new MeshStandardMaterial({ color: '#1b1c20', roughness: 0.35, metalness: 0.6 }),
      // The lamp's own light sits inside the shade.
      { castShadow: false },
    ),
  );
  // White enamel inside, lit by the bulb while the lamp is on.
  const lining = new MeshStandardMaterial({
    color: '#e9e4da',
    roughness: 0.5,
    emissive: '#ffd2a0',
    emissiveIntensity: 0.9,
    side: BackSide,
  });
  const inside = makeMesh(shadeShape, lining, { castShadow: false, receiveShadow: false });
  inside.scale.setScalar(0.97);
  shade.add(inside);
  const bulbGlow = glow('#ffd9a8', 12);
  const bulb = makeMesh(new SphereGeometry(0.022, 16, 12), bulbGlow, {
    castShadow: false,
  });
  bulb.position.y = 0.075;
  shade.add(bulb);
  shade.position.copy(head);
  const pointing = aim.clone().sub(head).normalize();
  // Lathe opens along +y; turn it so the opening faces the desk.
  shade.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), pointing);
  shade.position.addScaledVector(pointing, -0.02);
  group.add(shade);
  group.add(
    lampDetails(
      {
        base,
        pivot,
        elbow,
        head,
        shade: { center: shade.position, pointing, rimRadius: 0.078, rimHeight: 0.125 },
      },
      paint,
    ),
  );

  const light = new SpotLight('#ffb36b', 1.35, 0, 0.72, 0.2, 2);
  light.position.copy(head).addScaledVector(pointing, 0.07);
  light.target.position.copy(aim);
  light.castShadow = quality.shadows;
  light.shadow.mapSize.set(quality.lampShadowSize, quality.lampShadowSize);
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.01;
  light.shadow.radius = 3;
  light.shadow.camera.near = 0.05;
  light.shadow.camera.far = 4;
  group.add(light, light.target);

  // Lamplight bouncing off the desk mat lifts the front of the monitor and the PC
  // out of the dark, the way a real pool of light on a desk does.
  const bounce = new PointLight('#ffc690', 0.55, 2.6, 1.2);
  // Over the front edge of the desk, low enough that its reflection lands
  // below the screen and high enough (a hand above the keys) that it never
  // burns a hot spot into the caps right under it.
  bounce.position.set(0.98, 0.93, -1.4);
  group.add(bounce);
  return { group, daylight: nightLamp([light, bounce], [bulbGlow, lining]) };
}

function buildShelf(): Group {
  const group = new Group();
  group.name = 'shelf';
  const width = SHELF.maxX - SHELF.minX;
  const maps = woodMaps(
    { planks: 1, dark: [38, 24, 16], light: [104, 70, 46], seed: 41, seams: false },
    [1, 0.3],
  );
  const board = new MeshStandardMaterial({ ...maps, roughness: 1 });
  group.add(
    place(
      box(width, 0.025, SHELF.depth, board, { radius: 0.004 }),
      (SHELF.minX + SHELF.maxX) / 2,
      SHELF.y,
      ROOM.backZ + SHELF.depth / 2,
    ),
  );
  // Two steel L brackets: one bent strip, its upright screwed flat to the
  // wall and its arm running back under the board from the same corner, a
  // diagonal strut bracing the two and a screw up into the board.
  const bracket = metal('#15161a', 0.5);
  const screw = metal('#3a3b40', 0.4);
  const underside = SHELF.y - 0.0125;
  const strip = 0.004;
  const upright = 0.15;
  const arm = SHELF.depth - 0.03;
  const brace = 0.1;
  const head = (from: Vector3, to: Vector3) =>
    group.add(rod(from, to, 0.0035, screw, { radialSegments: 10 }));
  for (const x of [SHELF.minX + 0.12, SHELF.maxX - 0.12]) {
    const wall = ROOM.backZ;
    group.add(
      place(box(0.022, upright, strip, bracket), x, underside - upright / 2, wall + strip / 2),
    );
    group.add(place(box(0.022, strip, arm, bracket), x, underside - strip / 2, wall + arm / 2));
    // Strut from low on the upright to partway along the arm.
    const from = new Vector3(x, underside - brace, wall + strip);
    const to = new Vector3(x, underside - strip, wall + brace);
    group.add(rod(from, to, 0.0032, bracket, { radialSegments: 8 }));
    for (const y of [underside - 0.04, underside - 0.125]) {
      head(new Vector3(x, y, wall + strip), new Vector3(x, y, wall + strip + 0.0018));
    }
    const under = underside - strip;
    head(
      new Vector3(x, under, wall + arm - 0.03),
      new Vector3(x, under - 0.0018, wall + arm - 0.03),
    );
  }
  return group;
}

/** Gaming chair rolled off to the side of the room, out of the way of the desk and the board. */
export function buildFurniture(quality: Quality) {
  const group = new Group();
  const lamp = buildLamp(quality);
  group.add(buildDesk(), lamp.group, buildShelf(), buildChair());
  return { group, daylight: lamp.daylight };
}
