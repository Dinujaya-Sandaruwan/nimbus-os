import {
  CylinderGeometry,
  BackSide,
  Group,
  LatheGeometry,
  PointLight,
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

import { lampDetails } from './lampParts';
import { woodMaps } from './textures';

function buildDesk(): Group {
  const group = new Group();
  group.name = 'desk';
  const width = DESK.maxX - DESK.minX;
  const centerX = (DESK.minX + DESK.maxX) / 2;
  const centerZ = ROOM.backZ + DESK.depth / 2;

  const walnut = woodMaps(
    {
      planks: 1,
      dark: [44, 28, 18],
      light: [112, 76, 50],
      seed: 31,
      seams: false,
      rings: 0.2,
      size: 1024,
      lines: 24,
      grainCells: 9,
      octaves: 3,
      pores: 0.7,
    },
    [1, 1],
  );
  walnut.map.rotation = Math.PI / 2;
  walnut.roughnessMap.rotation = Math.PI / 2;
  walnut.normalMap.rotation = Math.PI / 2;
  const top = new MeshStandardMaterial({ ...walnut, roughness: 1, envMapIntensity: 1.2 });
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
  const aim = new Vector3(0.92, DESK.topY, -1.68);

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

  const light = new SpotLight('#ffb36b', 1.35, 0, 0.72, 0.8, 2);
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
  const bounce = new PointLight('#ffc690', 0.45, 2.6, 1.2);
  // Low over the mat, so its reflection lands below the screen, not on it.
  bounce.position.set(0.98, 0.8, -1.5);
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
  const bracket = metal('#15161a', 0.5);
  for (const x of [SHELF.minX + 0.12, SHELF.maxX - 0.12]) {
    group.add(place(box(0.02, 0.14, 0.004, bracket), x, SHELF.y - 0.08, ROOM.backZ + 0.002));
    group.add(
      place(
        box(0.02, 0.004, SHELF.depth - 0.03, bracket),
        x,
        SHELF.y - 0.015,
        ROOM.backZ + SHELF.depth / 2,
      ),
    );
  }
  return group;
}

/** Gaming chair rolled off to the side of the room, out of the way of the desk and the board. */
function buildChair(): Group {
  const group = new Group();
  group.name = 'chair';
  const leather = new MeshStandardMaterial({ color: '#141417', roughness: 0.48, metalness: 0 });
  const accent = new MeshStandardMaterial({ color: '#8c1c2a', roughness: 0.5 });
  const steel = metal('#1d1e22', 0.4);

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const leg = box(0.3, 0.035, 0.05, steel, { radius: 0.01 });
    leg.position.set(Math.cos(angle) * 0.15, 0.075, Math.sin(angle) * 0.15);
    leg.rotation.y = -angle;
    group.add(leg);
    const wheel = makeMesh(new CylinderGeometry(0.028, 0.028, 0.03, 16), steel);
    wheel.rotation.x = Math.PI / 2;
    wheel.rotation.y = -angle;
    wheel.position.set(Math.cos(angle) * 0.29, 0.03, Math.sin(angle) * 0.29);
    group.add(wheel);
  }
  group.add(place(makeMesh(new CylinderGeometry(0.025, 0.028, 0.32, 16), steel), 0, 0.25, 0));
  group.add(place(box(0.52, 0.1, 0.52, leather, { radius: 0.04, segments: 3 }), 0, 0.46, 0));

  const back = new Group();
  back.add(place(box(0.5, 0.82, 0.1, leather, { radius: 0.045, segments: 3 }), 0, 0.41, 0));
  back.add(place(box(0.05, 0.7, 0.02, accent, { radius: 0.008 }), -0.17, 0.4, 0.05));
  back.add(place(box(0.05, 0.7, 0.02, accent, { radius: 0.008 }), 0.17, 0.4, 0.05));
  back.add(place(box(0.26, 0.12, 0.08, leather, { radius: 0.04, segments: 3 }), 0, 0.72, 0.08));
  back.position.set(0, 0.5, -0.24);
  back.rotation.x = -0.12;
  group.add(back);

  for (const x of [-0.27, 0.27]) {
    group.add(place(box(0.035, 0.22, 0.04, steel), x, 0.6, -0.02));
    group.add(place(box(0.07, 0.03, 0.26, leather, { radius: 0.012 }), x, 0.72, 0.02));
  }

  group.position.set(-1.9, 0, -0.6);
  group.rotation.y = 0.9;
  return group;
}

export function buildFurniture(quality: Quality) {
  const group = new Group();
  const lamp = buildLamp(quality);
  group.add(buildDesk(), lamp.group, buildShelf(), buildChair());
  return { group, daylight: lamp.daylight };
}
