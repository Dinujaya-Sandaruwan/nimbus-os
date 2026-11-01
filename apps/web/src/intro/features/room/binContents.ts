import {
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { makeMesh, place } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';
import { stickyNoteTexture } from '@/intro/shared/textures/stickyNote';

import { crumpledPaper, type PaperKind } from './binPaper';
import { spinnerLabelTexture } from './spinnerCan';

const KINDS: PaperKind[] = ['printed', 'plain', 'ruled', 'printed', 'plain'];

/**
 * Crumpled paper packed into the bin up to `top`, in layers that hug the
 * wall, so it shows through the perforations all the way down and the
 * balls at the top rest on the ones beneath. `inside(y)` is the bin's inner
 * radius at height y. Balls are merged into one mesh per kind of paper; the
 * buried ones are coarser, since only their outsides show through the holes.
 */
function paperPile(
  paper: Record<PaperKind, MeshStandardMaterial>,
  inside: (y: number) => number,
  top: number,
): Group {
  const rng = createRng(41);
  const pieces: Record<PaperKind, BufferGeometry[]> = { plain: [], printed: [], ruled: [] };
  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const scale = new Vector3();
  let seed = 100;
  const add = (x: number, y: number, z: number, diameter: number, detail: number) => {
    const kind = KINDS[Math.floor(rng() * KINDS.length)] ?? 'plain';
    const geometry = crumpledPaper(seed++, detail);
    rotation.setFromEuler(new Euler(rng() * 6.3, rng() * 6.3, rng() * 6.3));
    matrix.compose(new Vector3(x, y, z), rotation, scale.setScalar(diameter));
    pieces[kind].push(geometry.applyMatrix4(matrix));
  };

  const layers = 6;
  for (let layer = 0; layer < layers; layer++) {
    const y = 0.034 + (layer / (layers - 1)) * (top - 0.034);
    const buried = layer < layers - 1;
    // A ring against the wall, each ball as close to it as its size allows...
    const ring = inside(y) - 0.034;
    const count = Math.round((Math.PI * 2 * ring) / 0.054);
    const turn = rng() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const angle = turn + (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const diameter = 0.056 + rng() * 0.02;
      const reach = inside(y) - diameter * 0.48;
      add(
        Math.sin(angle) * reach,
        y + (rng() - 0.5) * 0.012,
        Math.cos(angle) * reach,
        diameter,
        buried ? 5 : 10,
      );
    }
    // ...and the middle filled in, mounded a little, so nothing shows a gap from above.
    for (let i = 0; i < 3; i++) {
      const angle = rng() * Math.PI * 2;
      const reach = rng() * 0.035;
      add(
        Math.sin(angle) * reach,
        y + 0.01,
        Math.cos(angle) * reach,
        0.062 + rng() * 0.02,
        buried ? 4 : 10,
      );
    }
  }

  const group = new Group();
  for (const kind of Object.keys(pieces) as PaperKind[]) {
    if (pieces[kind].length === 0) continue;
    const geometry = mergeGeometries(pieces[kind]);
    // Deep in a bin the paper only sees a little of the room through the
    // holes and the opening, so it greys towards the bottom. Screen-space AO
    // can't see that through a see-through wall, so it is baked in.
    const position = geometry.getAttribute('position');
    const shade = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const depth = Math.min(1, Math.max(0, position.getY(i) / (top + 0.03)));
      shade.fill(0.16 + 0.84 * depth ** 2.2, i * 3, i * 3 + 3);
    }
    geometry.setAttribute('color', new BufferAttribute(shade, 3));
    const material = paper[kind].clone();
    material.vertexColors = true;
    group.add(makeMesh(geometry, material));
  }
  return group;
}

/**
 * An empty Spinner can, stood on and kicked into the bin: flattened through
 * the middle and spread sideways, bent, its wall buckled in ridges. Built
 * as the printed wall and the bare aluminium ends, each deformed the same
 * way by height, lying along y from 0 to 0.134.
 */
function crushedCan(): Group {
  const aluminium = new MeshStandardMaterial({
    color: '#a2a6ad',
    roughness: 0.42,
    metalness: 1,
    envMapIntensity: 0.65,
  });
  const label = new MeshStandardMaterial({
    map: spinnerLabelTexture('original'),
    metalness: 0.5,
    roughness: 0.32,
  });
  const shapes: [BufferGeometry, MeshStandardMaterial][] = [
    // Base and stand ring, closed underneath.
    [new CylinderGeometry(0.0264, 0.022, 0.013, 40, 2).translate(0, 0.0065, 0), aluminium],
    // The printed wall, its wrap starting at the back like the desk cans.
    [
      new CylinderGeometry(0.0266, 0.0266, 0.105, 40, 30, true, Math.PI).translate(0, 0.0655, 0),
      label,
    ],
    // Shoulder and lid.
    [new CylinderGeometry(0.0232, 0.0266, 0.016, 40, 2).translate(0, 0.126, 0), aluminium],
  ];
  const group = new Group();
  const point = new Vector3();
  const parts: Mesh[] = [];
  for (const [geometry, material] of shapes) {
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      const t = (point.y - 0.067) / 0.067;
      const crush = Math.exp(-((t / 0.5) ** 2));
      const angle = Math.atan2(point.x, point.z);
      // Buckling: a few diagonal ridges where the wall folded.
      const buckle = 1 - 0.14 * crush * Math.max(0, Math.sin(angle * 4 + t * 6 + 1.3));
      point.x *= (1 - 0.62 * crush) * buckle;
      point.z *= (1 + 0.28 * crush) * buckle;
      // Shortened a little where it folded, and bent like a banana.
      point.y -= 0.012 * Math.sin(t * Math.PI * 0.5) * crush;
      point.x += 0.006 * (1 - t * t);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.computeVertexNormals();
    parts.push(makeMesh(geometry, material));
  }
  // Centred on the origin, so it can be laid down by its middle.
  group.add(place(new Group().add(...parts), 0, -0.067, 0));
  return group;
}

/** A yellow sticky note, done with: folded once across and curling at the glue strip. */
function stickyNote(): Mesh {
  const size = 0.076;
  const geometry = new PlaneGeometry(size, size, 12, 12).rotateX(-Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / size;
    const z = position.getZ(i) / size;
    const fold = 0.014 * (0.5 - Math.abs(x + z * 0.3));
    const curl = 0.02 * Math.max(0, -z - 0.2) ** 2;
    position.setY(i, fold + curl);
  }
  geometry.computeVertexNormals();
  return makeMesh(
    geometry,
    new MeshStandardMaterial({
      map: stickyNoteTexture(['standup', '10:00'], 'yellow', 9),
      roughness: 0.85,
      side: DoubleSide,
    }),
    { castShadow: false },
  );
}

/**
 * A sheet thrown in flat rather than screwed up, slid down the back of the
 * bin and curling round its wall, its top edge standing a little proud of
 * the rim. `inside(y)` is the bin's inner radius at height y.
 */
function looseSheet(paper: MeshStandardMaterial, inside: (y: number) => number): Mesh {
  const width = 0.17;
  const height = 0.2;
  const bottom = 0.13;
  const geometry = new PlaneGeometry(width, height, 24, 16);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i) + height / 2 + bottom;
    // Wrapped round the inside of the wall, a few millimetres off it, with
    // a lazy wave and the top corner flopping inwards.
    const radius = inside(Math.min(y, 0.3)) - 0.006 - 0.004 * Math.sin(y * 60);
    const angle = Math.PI + x / radius;
    const flop = Math.max(0, y - 0.3) * (0.4 + (x / width) * 0.8);
    position.setXYZ(
      i,
      Math.sin(angle) * (radius - flop),
      y + 0.012 * (x / width) ** 2,
      Math.cos(angle) * (radius - flop),
    );
  }
  geometry.computeVertexNormals();
  const material = paper.clone();
  material.side = DoubleSide;
  return makeMesh(geometry, material, { castShadow: false });
}

/**
 * What's in the bin, in the bin's own frame (floor centre at the origin):
 * packed paper up to just under the rim, with a flat sheet down the back,
 * a crushed can and a sticky note lying on top.
 */
export function binContents(
  paper: Record<PaperKind, MeshStandardMaterial>,
  inside: (y: number) => number,
  rim: number,
): Group {
  const group = new Group();
  group.add(paperPile(paper, inside, rim - 0.045));
  group.add(looseSheet(paper.printed, inside));

  const can = crushedCan();
  // Lying on the pile at the front right, label up.
  group.add(place(can, 0.005, rim - 0.035, 0.035, [0.25, 0.6, Math.PI / 2 - 0.12]));
  group.add(place(stickyNote(), -0.045, rim - 0.022, 0.03, [0.15, 0.9, -0.1]));
  return group;
}
