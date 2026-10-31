import {
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  RectAreaLight,
  Vector3,
} from 'three';

import { CORKBOARD, DESK, ROOM, TOWER } from '@/intro/shared/layout';
import { glow, plastic } from '@/intro/shared/render/materials';
import { box, makeMesh, place, tube } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import { cardboardTexture } from './textures';

/** Moving boxes nobody unpacked, stacked under the notice board, pizza box on top. */
function buildBoxes(): Group {
  const group = new Group();
  const big = new MeshStandardMaterial({ map: cardboardTexture(7), roughness: 0.95 });
  const small = new MeshStandardMaterial({ map: cardboardTexture(19), roughness: 0.95 });
  const x = CORKBOARD.x - 0.2;
  const z = ROOM.backZ + 0.3;
  group.add(place(box(0.55, 0.42, 0.45, big, { radius: 0.01 }), x, 0.21, z, [0, 0.08, 0]));
  group.add(
    place(box(0.42, 0.3, 0.36, small, { radius: 0.01 }), x + 0.05, 0.57, z + 0.02, [0, -0.12, 0]),
  );

  const pizza = new MeshStandardMaterial({ color: '#c9a778', roughness: 0.9 });
  const lid = box(0.36, 0.035, 0.36, pizza, { radius: 0.004 });
  group.add(place(lid, x + 0.02, 0.74, z + 0.04, [0, 0.35, 0]));
  // A red logo stamp on the lid.
  const stamp = makeMesh(new CylinderGeometry(0.07, 0.07, 0.001, 24), plastic('#b3262c', 0.8), {
    castShadow: false,
  });
  group.add(place(stamp, x + 0.02, 0.758, z + 0.04));
  return group;
}

/** Bin under the desk, overflowing, with a few paper balls that missed. */
function buildBin(): Group {
  const group = new Group();
  const mesh = new MeshStandardMaterial({
    color: '#2a2c33',
    roughness: 0.6,
    metalness: 0.4,
    side: DoubleSide,
  });
  const binX = 0.62;
  const binZ = ROOM.backZ + 0.3;
  group.add(
    place(makeMesh(new CylinderGeometry(0.13, 0.11, 0.3, 28, 1, true), mesh), binX, 0.15, binZ),
  );
  group.add(place(makeMesh(new CylinderGeometry(0.11, 0.11, 0.005, 28), mesh), binX, 0.003, binZ));

  const rng = createRng(12);
  const balls: Vector3[] = [
    new Vector3(binX - 0.03, 0.29, binZ + 0.02),
    new Vector3(binX + 0.05, 0.31, binZ - 0.03),
    new Vector3(binX + 0.01, 0.34, binZ + 0.01),
    new Vector3(binX + 0.22, 0.035, binZ + 0.18),
    new Vector3(binX - 0.2, 0.035, binZ + 0.3),
    new Vector3(binX + 0.4, 0.035, binZ + 0.45),
  ];
  const paper = new InstancedMesh(
    new IcosahedronGeometry(1, 1),
    new MeshStandardMaterial({ color: '#e7e3d8', roughness: 0.95, flatShading: true }),
    balls.length,
  );
  paper.castShadow = true;
  paper.receiveShadow = true;
  const matrix = new Matrix4();
  const q = new Quaternion();
  balls.forEach((position, index) => {
    q.setFromAxisAngle(new Vector3(rng(), rng(), rng()).normalize(), rng() * Math.PI);
    const r = 0.03 + rng() * 0.01;
    matrix.compose(position, q, new Vector3(r, r * (0.8 + rng() * 0.3), r));
    paper.setMatrixAt(index, matrix);
  });
  group.add(paper);
  return group;
}

/** Power strip behind the desk with a lit switch and the cables feeding it. */
function buildPower(): Group {
  const group = new Group();
  const stripX = 1.95;
  const stripZ = ROOM.backZ + 0.1;
  group.add(
    place(
      box(0.34, 0.035, 0.06, plastic('#e8e8ea', 0.45), { radius: 0.006 }),
      stripX,
      0.018,
      stripZ,
    ),
  );
  group.add(
    place(
      makeMesh(new CylinderGeometry(0.006, 0.006, 0.004, 12), glow('#ff2a2a', 8), {
        castShadow: false,
      }),
      stripX - 0.15,
      0.037,
      stripZ,
    ),
  );
  const black = plastic('#0d0d10', 0.5);
  for (let i = 0; i < 4; i++) {
    group.add(
      place(
        box(0.03, 0.025, 0.04, black, { radius: 0.004 }),
        stripX - 0.09 + i * 0.065,
        0.047,
        stripZ,
      ),
    );
  }

  // Cables drop from the back of the desk into the strip; one runs to the wall socket.
  const cable = plastic('#0a0a0c', 0.6);
  const deskBack = ROOM.backZ + 0.05;
  const drops: [number, number][] = [
    [TOWER.x - 0.05, 0],
    [1.3, 1],
    [1.05, 2],
    [2.3, 3],
  ];
  for (const [fromX, slot] of drops) {
    const plugX = stripX - 0.09 + slot * 0.065;
    group.add(
      tube(
        [
          new Vector3(fromX, DESK.topY - 0.02, deskBack),
          new Vector3(fromX + (plugX - fromX) * 0.2, 0.42, deskBack + 0.01),
          new Vector3(fromX + (plugX - fromX) * 0.7, 0.05, deskBack + 0.04),
          new Vector3(plugX, 0.06, stripZ - 0.02),
        ],
        0.004,
        cable,
        { segments: 32, radialSegments: 6 },
      ),
    );
  }
  group.add(
    tube(
      [
        new Vector3(stripX + 0.17, 0.018, stripZ),
        new Vector3(stripX + 0.05, 0.006, stripZ + 0.14),
        new Vector3(1.8, 0.006, ROOM.backZ + 0.08),
        new Vector3(1.72, 0.3, ROOM.backZ + 0.025),
      ],
      0.004,
      plastic('#e8e8ea', 0.5),
      { segments: 32, radialSegments: 6 },
    ),
  );
  return group;
}

/**
 * LED strip hidden under the desk's back edge, washing the wall purple. The
 * light sits just below the desk top and faces up the wall.
 */
function buildDeskGlow(): Group {
  const group = new Group();
  const width = DESK.maxX - DESK.minX - 0.3;
  const x = (DESK.minX + DESK.maxX) / 2;
  const light = new RectAreaLight('#8a4dff', 4, width, 0.05);
  light.position.set(x, DESK.topY - 0.05, ROOM.backZ + 0.06);
  light.lookAt(x, DESK.topY + 1, ROOM.backZ - 0.15);
  group.add(light);
  group.add(
    place(
      box(width, 0.008, 0.01, glow('#a36bff', 5), { castShadow: false }),
      x,
      DESK.topY - 0.045,
      ROOM.backZ + 0.05,
    ),
  );
  return group;
}

export function buildClutter(): Group {
  const group = new Group();
  group.name = 'clutter';
  group.add(buildBoxes(), buildBin(), buildPower(), buildDeskGlow());
  return group;
}
