import { BoxGeometry, Group, type Material, MeshStandardMaterial, PlaneGeometry } from 'three';

import { ROOM, SHELF } from '@/intro/shared/layout';
import { makeMesh } from '@/intro/shared/render/meshes';
import { createRng } from '@/intro/shared/textures/noise';

import { bookSpineTexture, type ShelfBook } from './bookSpines';

/** Hardcover boards and how far they stand proud of the page block. */
const BOARD = 0.0028;
const SQUARE = 0.003;
/** Depth of a spine: the boards' hinge plus the rounded back. */
const SPINE = 0.004;

const BOOKS: ShelfBook[] = [
  {
    title: 'Operating Systems',
    author: 'R. Halvorsen',
    kind: 'jacket',
    color: '#2c4366',
    ink: '#efe6cf',
    boards: '#1d2430',
    font: 'sans',
    mark: 'disc',
    width: 0.046,
    height: 0.246,
    depth: 0.19,
  },
  {
    title: 'Compilers',
    author: 'Ahlberg & Musa',
    kind: 'cloth',
    color: '#6a2b31',
    ink: '#cfae66',
    font: 'serif',
    mark: 'leaf',
    width: 0.041,
    height: 0.238,
    depth: 0.175,
  },
  {
    title: 'The Linux Kernel',
    author: 'D. Okafor',
    kind: 'paperback',
    color: '#1d1e22',
    ink: '#e8bd52',
    font: 'condensed',
    mark: 'square',
    width: 0.033,
    height: 0.228,
    depth: 0.165,
  },
  {
    title: 'x86 Assembly',
    author: 'P. Ruiz',
    kind: 'paperback',
    color: '#d6ccb4',
    ink: '#24211d',
    font: 'slab',
    mark: 'type',
    width: 0.027,
    height: 0.214,
    depth: 0.152,
  },
  {
    title: 'Computer Networks',
    author: 'E. Lindqvist',
    kind: 'jacket',
    color: '#305847',
    ink: '#efece2',
    boards: '#34312c',
    font: 'sans',
    mark: 'disc',
    width: 0.052,
    height: 0.252,
    depth: 0.19,
  },
  {
    title: 'The Quiet Orbit',
    author: 'Mara Ellison',
    kind: 'paperback',
    color: '#b97d48',
    ink: '#1f1b17',
    font: 'serif',
    mark: 'leaf',
    width: 0.024,
    height: 0.178,
    depth: 0.11,
  },
  {
    title: 'WebAssembly in Depth',
    author: 'J. Cole',
    kind: 'paperback',
    color: '#54448a',
    ink: '#f4f1ea',
    font: 'sans',
    mark: 'square',
    width: 0.022,
    height: 0.232,
    depth: 0.186,
  },
  {
    title: 'Algorithms',
    author: 'Sedlak',
    kind: 'cloth',
    color: '#3a3934',
    ink: '#c49f4f',
    font: 'serif',
    across: true,
    mark: 'type',
    width: 0.062,
    height: 0.255,
    depth: 0.195,
  },
  {
    title: 'Field Notes on Type',
    author: 'H. Iwata',
    kind: 'paperback',
    color: '#e4ddcd',
    ink: '#a3352d',
    font: 'condensed',
    mark: 'type',
    width: 0.02,
    height: 0.21,
    depth: 0.14,
  },
];

/** A spine: a slab whose face bows out into a round on a hardcover, nearly flat on a paperback. */
function spineGeometry(width: number, height: number, depth: number, bow: number) {
  const geometry = new BoxGeometry(width, height, depth, 10, 1, 1);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    if (position.getZ(i) <= 0) continue;
    const across = position.getX(i) / (width / 2);
    position.setZ(i, position.getZ(i) + bow * (1 - across * across));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * One book standing on its tail, spine to +z, centred on x with its tail at
 * y = 0. Hardcovers have boards standing proud of the pages; a dust jacket
 * has slid down a few millimetres, so the cloth shows at the head.
 */
function book(spec: ShelfBook, seed: number, pages: Material): Group {
  const group = new Group();
  const rng = createRng(seed);
  const { width: w, height: h, depth: d } = spec;
  const spineMap = bookSpineTexture(spec, seed);
  const shine = spec.kind === 'jacket' ? 0.42 : spec.kind === 'paperback' ? 0.55 : 0.82;
  const cover = new MeshStandardMaterial({ color: spec.color, roughness: shine });
  const face = new MeshStandardMaterial({ map: spineMap, roughness: shine });
  const add = (
    geometry: BoxGeometry,
    material: Material | Material[],
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = makeMesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };

  if (spec.kind === 'paperback') {
    const skin = 0.0007;
    add(new BoxGeometry(w - 2 * skin, h - 0.001, d - skin), pages, 0, h / 2, -skin / 2);
    for (const side of [-1, 1]) {
      const panel = add(new BoxGeometry(skin, h, d), cover, (side * (w - skin)) / 2, h / 2, 0);
      // A much-read paperback no longer closes flat: the front cover springs open a touch.
      if (side > 0 && rng() > 0.5) {
        panel.rotation.y = 0.025;
        panel.position.x += 0.0012;
      }
    }
    add(
      spineGeometry(w, h, skin * 1.2, 0.0006),
      [cover, cover, cover, cover, face, cover],
      0,
      h / 2,
      d / 2,
    );
    return group;
  }

  const boards =
    spec.kind === 'jacket'
      ? new MeshStandardMaterial({ color: spec.boards ?? spec.color, roughness: 0.85 })
      : cover;
  // The page block, set in from the boards at head, tail and fore-edge.
  add(
    new BoxGeometry(w - 2 * BOARD, h - 2 * SQUARE, d - SQUARE - SPINE),
    pages,
    0,
    h / 2,
    (SQUARE - SPINE) / 2,
  );
  for (const side of [-1, 1]) {
    add(
      new BoxGeometry(BOARD, h, d - SPINE * 0.5),
      boards,
      (side * (w - BOARD)) / 2,
      h / 2,
      -SPINE * 0.25,
    );
  }
  if (spec.kind === 'cloth') {
    add(
      spineGeometry(w, h, SPINE, 0.0028),
      [cover, cover, cover, cover, face, cover],
      0,
      h / 2,
      d / 2 - SPINE / 2,
    );
    return group;
  }
  // Cloth spine beneath, then the jacket over it, slipped down and shorter than the boards.
  add(spineGeometry(w, h, SPINE, 0.0026), boards, 0, h / 2, d / 2 - SPINE / 2 - 0.0004);
  const slip = 0.0035 + rng() * 0.002;
  add(
    spineGeometry(w + 0.0008, h - slip, SPINE * 0.3, 0.003),
    [cover, cover, cover, cover, face, cover],
    0,
    (h - slip) / 2 + 0.0004,
    d / 2 + 0.0002,
  );
  for (const side of [-1, 1]) {
    const flap = makeMesh(new PlaneGeometry(d - 0.006, h - slip), cover, { castShadow: false });
    flap.rotation.y = (side * Math.PI) / 2;
    flap.position.set(side * (w / 2 + 0.0004), (h - slip) / 2 + 0.0004, 0.002);
    group.add(flap);
  }
  return group;
}

/**
 * The books on the wall shelf, spines roughly lined up with its front edge
 * the way they get pushed in, heights and depths all over the place, the
 * last one fallen against its neighbour.
 */
export function buildShelfBooks(surface: number): Group {
  const group = new Group();
  group.name = 'shelf-books';
  const rng = createRng(310);
  const pages = new MeshStandardMaterial({ color: '#e3dac4', roughness: 0.92 });
  const front = ROOM.backZ + SHELF.depth - 0.012;
  let x = SHELF.minX + 0.03;
  BOOKS.forEach((spec, index) => {
    const mesh = book(spec, 100 + index, pages);
    const z = front - spec.depth / 2 - rng() * 0.012;
    const last = index === BOOKS.length - 1;
    if (last) {
      // Leaning left, its top corner resting on the previous book's side.
      const lean = 0.19;
      mesh.rotation.z = lean;
      mesh.position.set(
        x + (spec.width / 2) * Math.cos(lean) + spec.height * Math.sin(lean),
        surface + (spec.width / 2) * Math.sin(lean),
        z,
      );
    } else {
      // Not every book stands quite square.
      mesh.rotation.y = (rng() - 0.5) * 0.03;
      mesh.position.set(x + spec.width / 2, surface, z);
    }
    group.add(mesh);
    x += spec.width + 0.0008 + rng() * 0.0015;
  });
  return group;
}
