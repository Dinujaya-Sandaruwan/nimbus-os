import { BoxGeometry, Group, type Material, MeshStandardMaterial, PlaneGeometry } from 'three';

import { ROOM, SHELF } from '@/intro/shared/layout';
import { makeMesh } from '@/intro/shared/render/meshes';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

import { bookSpineTexture, type ShelfBook } from './bookSpines';
import { DISPLAY_BOOK, DISPLAY_LEAN, displayBook } from './displayBook';

/** Hardcover boards and how far they stand proud of the page block. */
const BOARD = 0.0028;
const SQUARE = 0.003;
/** Depth of a spine: the boards' hinge plus the rounded back. */
const SPINE = 0.004;

/**
 * Real books a developer keeps within reach, each in the colours of the
 * edition most people own: programming classics, then the habit and focus
 * books, the small Austin Kleon pair, and Ikigai leaning on the end.
 */
const BOOKS: ShelfBook[] = [
  // O'Reilly's red title block
  {
    title: 'Designing Data-Intensive Applications',
    author: 'Martin Kleppmann',
    kind: 'paperback',
    color: '#c8202b',
    ink: '#ffffff',
    press: "O'REILLY",
    font: 'serif',
    mark: 'type',
    width: 0.031,
    height: 0.226,
    depth: 0.174,
  },
  // the black galaxy cover
  {
    title: 'Clean Code',
    author: 'Robert C. Martin',
    kind: 'paperback',
    color: '#15171c',
    ink: '#f2f2f2',
    authorInk: '#e9a640',
    press: 'PRENTICE HALL',
    font: 'sans',
    mark: 'type',
    width: 0.025,
    height: 0.229,
    depth: 0.176,
  },
  // the 20th anniversary edition, parchment
  {
    title: 'The Pragmatic Programmer',
    author: 'Thomas & Hunt',
    kind: 'jacket',
    color: '#e8e1d2',
    ink: '#2b2724',
    boards: '#2a2a2e',
    press: 'Addison-Wesley',
    font: 'serif',
    mark: 'type',
    width: 0.029,
    height: 0.241,
    depth: 0.185,
  },
  // black on golden yellow
  {
    title: 'Deep Work',
    author: 'Cal Newport',
    kind: 'jacket',
    color: '#f0b62b',
    ink: '#121212',
    boards: '#1d1d1f',
    press: 'GRAND CENTRAL',
    font: 'sans',
    mark: 'type',
    width: 0.029,
    height: 0.239,
    depth: 0.162,
  },
  // copper title on cream
  {
    title: 'Atomic Habits',
    author: 'James Clear',
    kind: 'jacket',
    color: '#f4f0e6',
    ink: '#b5835a',
    authorInk: '#1c1c1c',
    boards: '#2b2b2b',
    press: 'AVERY',
    font: 'sans',
    mark: 'type',
    width: 0.028,
    height: 0.235,
    depth: 0.159,
  },
  // the warm rust of the cover photo
  {
    title: 'The 5 Second Rule',
    author: 'Mel Robbins',
    kind: 'jacket',
    color: '#9a4a2c',
    ink: '#f6efe4',
    boards: '#1f1f22',
    press: 'SAVIO REPUBLIC',
    font: 'sans',
    mark: 'type',
    width: 0.026,
    height: 0.232,
    depth: 0.154,
  },
  // black on lemon yellow
  {
    title: 'Hooked',
    author: 'Nir Eyal',
    kind: 'jacket',
    color: '#f3e23d',
    ink: '#16161a',
    boards: '#222224',
    press: 'PORTFOLIO',
    font: 'sans',
    mark: 'type',
    width: 0.022,
    height: 0.218,
    depth: 0.148,
  },
  // sage title on off-white
  {
    title: 'The Psychology of Money',
    author: 'Morgan Housel',
    kind: 'paperback',
    color: '#f0ebe0',
    ink: '#4f6e60',
    authorInk: '#1c1c1c',
    press: 'Harriman House',
    font: 'serif',
    mark: 'square',
    width: 0.02,
    height: 0.198,
    depth: 0.13,
  },
  // hand lettering on black
  {
    title: 'Steal Like an Artist',
    author: 'Austin Kleon',
    kind: 'paperback',
    color: '#141414',
    ink: '#f4f4f4',
    press: 'WORKMAN',
    font: 'hand',
    mark: 'type',
    width: 0.014,
    height: 0.184,
    depth: 0.158,
  },
  // hand lettering on yellow
  {
    title: 'Show Your Work!',
    author: 'Austin Kleon',
    kind: 'paperback',
    color: '#f6ce1e',
    ink: '#141414',
    press: 'WORKMAN',
    font: 'hand',
    mark: 'type',
    width: 0.014,
    height: 0.186,
    depth: 0.154,
  },
  // black and red on white
  {
    title: 'IKIGAI',
    author: 'García & Miralles',
    kind: 'jacket',
    color: '#f1eee6',
    ink: '#1c1c1c',
    authorInk: '#a8322c',
    boards: '#7a2a26',
    press: 'PENGUIN',
    font: 'serif',
    mark: 'disc',
    width: 0.022,
    height: 0.19,
    depth: 0.132,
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
 * The head of a page block: the edges of hundreds of sheets, each running
 * from spine to fore-edge, so fine lines across the book's thickness (u)
 * with the outermost pages, next to the covers, a shade darker.
 */
function pageEdgeTexture() {
  const { canvas, ctx } = createCanvas(96, 16);
  const rng = createRng(77);
  ctx.fillStyle = '#efe7d2';
  ctx.fillRect(0, 0, 96, 16);
  for (let x = 0; x < 96; x++) {
    const shade = (rng() - 0.5) * 0.36;
    ctx.fillStyle = shade < 0 ? `rgba(120,100,70,${-shade})` : `rgba(255,252,240,${shade})`;
    ctx.fillRect(x, 0, 1, 16);
  }
  for (const [x0, dir] of [
    [0, 1],
    [95, -1],
  ] as const) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(90,72,50,${0.3 * (1 - i / 6)})`;
      ctx.fillRect(x0 + dir * i, 0, 1, 16);
    }
  }
  return canvasTexture(canvas);
}

/**
 * One book standing on its tail, spine to +z, centred on x with its tail at
 * y = 0. Hardcovers have boards standing proud of the pages; a dust jacket
 * has slid down a few millimetres, so the cloth shows at the head.
 */
function book(spec: ShelfBook, seed: number, pages: Material[]): Group {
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
    // The page block sits a hair below the covers, its head just showing between them.
    const block = h - 0.0025;
    add(new BoxGeometry(w - 2 * skin, block, d - skin), pages, 0, block / 2, -skin / 2);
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
 * The books on the wall shelf: The 48 Laws of Power first, stood face-out
 * and leaning back against the wall so its cover shows, then the rest with
 * spines roughly lined up with the shelf's front edge the way they get
 * pushed in, heights and depths all over the place, the last one fallen
 * against its neighbour.
 */
export function buildShelfBooks(surface: number): Group {
  const group = new Group();
  group.name = 'shelf-books';
  const rng = createRng(310);
  const paper = new MeshStandardMaterial({ color: '#e3dac4', roughness: 0.92 });
  const head = new MeshStandardMaterial({ map: pageEdgeTexture(), roughness: 0.95 });
  // Box faces: sides, then head and tail, then spine and fore-edge.
  const pages = [paper, paper, head, head, paper, paper];
  const front = ROOM.backZ + SHELF.depth - 0.012;
  let x = SHELF.minX + 0.025;

  // Its foot stands off the wall just far enough for its top to rest there.
  const shown = displayBook(99, { paper, edge: head });
  const cover = DISPLAY_BOOK.depth;
  shown.rotation.x = -DISPLAY_LEAN;
  shown.position.set(
    x + cover / 2,
    surface,
    ROOM.backZ + 0.002 + DISPLAY_BOOK.height * Math.sin(DISPLAY_LEAN),
  );
  group.add(shown);
  x += cover + 0.014;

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
