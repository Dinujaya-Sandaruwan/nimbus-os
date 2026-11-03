import { BoxGeometry, Group, type Material, MeshStandardMaterial } from 'three';

import { makeMesh } from '@/intro/shared/render/meshes';

import { bookSpineTexture, type ShelfBook } from './bookSpines';
import { powerCoverTexture } from './displayBookCover';

/**
 * The book stood face-out at the start of the row: a ~450-page trade
 * paperback, 15 x 23 cm and 3.5 cm through. `width` is its thickness, as
 * for the books standing spine-out, and `depth` the width of its cover.
 */
export const DISPLAY_BOOK: ShelfBook = {
  title: 'The 48 Laws of Power',
  author: 'Robert Greene',
  kind: 'paperback',
  color: '#d4401f',
  ink: '#f0d78c',
  authorInk: '#f0d78c',
  press: 'PENGUIN',
  font: 'serif',
  mark: 'type',
  width: 0.035,
  height: 0.229,
  depth: 0.152,
};

/** How far it leans back from upright, its top resting on the wall. */
export const DISPLAY_LEAN = 0.1;

/** Cover board thickness. */
const SKIN = 0.0007;

export interface PageMaterials {
  paper: Material;
  /** Page-edge lines running along u; turned a quarter here where the head runs across the cover. */
  edge: MeshStandardMaterial;
}

/**
 * The paperback in its own frame: cover facing +z, back cover on z = 0,
 * spine to -x and tail on y = 0. Lean it back about x (its bottom back edge
 * stays put) and its top touches a wall `height * sin(lean)` behind it.
 */
export function displayBook(seed: number, { paper, edge }: PageMaterials): Group {
  const group = new Group();
  group.name = 'display-book';
  const { width: t, height: h, depth: w } = DISPLAY_BOOK;
  const stock = new MeshStandardMaterial({ color: DISPLAY_BOOK.color, roughness: 0.62 });
  const front = new MeshStandardMaterial({ map: powerCoverTexture(w / h), roughness: 0.58 });
  const spine = new MeshStandardMaterial({
    map: bookSpineTexture(DISPLAY_BOOK, seed),
    roughness: 0.6,
  });
  const headMap = edge.map?.clone();
  if (headMap) {
    headMap.center.set(0.5, 0.5);
    headMap.rotation = Math.PI / 2;
  }
  const head = new MeshStandardMaterial({ map: headMap ?? null, roughness: 0.95 });

  // The page block, its head just below the covers and its fore-edge flush with them.
  const block = h - 0.0025;
  const pages = makeMesh(new BoxGeometry(w - SKIN, block, t - 2 * SKIN), [
    edge,
    paper,
    head,
    head,
    paper,
    paper,
  ]);
  pages.position.set(SKIN / 2, block / 2, t / 2);
  group.add(pages);

  // Back cover, then the front with the printed face on its +z side.
  const back = makeMesh(new BoxGeometry(w, h, SKIN), stock);
  back.position.set(0, h / 2, SKIN / 2);
  const cover = makeMesh(new BoxGeometry(w, h, SKIN), [stock, stock, stock, stock, front, stock]);
  cover.position.set(0, h / 2, t - SKIN / 2);
  // The spine wraps the block's back edge, printed face out to -x.
  const strip = makeMesh(new BoxGeometry(SKIN, h, t), [stock, spine, stock, stock, stock, stock]);
  strip.position.set(-w / 2 - SKIN / 2, h / 2, t / 2);
  group.add(back, cover, strip);
  return group;
}
