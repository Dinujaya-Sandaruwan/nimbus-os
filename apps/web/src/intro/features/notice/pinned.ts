import { DoubleSide, Group, MeshStandardMaterial, type Texture } from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { place } from '@/intro/shared/render/meshes';
import { type NoteColor, stickyNoteTexture } from '@/intro/shared/textures/stickyNote';

import { card, cardHeight, cardShadow, pinShadow, pushpin } from './parts';
import {
  bigOTexture,
  cheatSheetTexture,
  contributionGraphTexture,
  duckPolaroidTexture,
  gitLogTexture,
  indexCardTexture,
  stickerTexture,
} from './pinnedTextures';

const CORK_Z = ROOM.backZ + 0.028;

interface Pinned {
  map: Texture;
  /** Size in metres. */
  width: number;
  height: number;
  /** Centre, as an offset from the board's right edge and centre. */
  x: number;
  y: number;
  tilt: number;
  /** Pushpin colour, or none for things that stick on their own. */
  pin?: string;
  /** Where the pin goes along the top edge, in metres from the middle, to keep it off printed text. */
  pinX?: number;
  roughness?: number;
  bow?: number;
  /** How far the bottom corners lift off the cork; thin paper curls more than card. */
  curl?: number;
}

/**
 * What a developer actually pins up beside a note: a shortcut cheat sheet,
 * a receipt-printer strip of `git log`, an index card with the architecture
 * sketched on it, a contribution graph printout, a Big-O sketch, the rubber duck's polaroid,
 * todo sticky notes and a "works on my machine" sticker. They fill the
 * board's right half, overlapping a little as real pinned things do.
 */
export function buildPinnedItems(): Group {
  const group = new Group();
  group.name = 'pinned-items';
  const right = CORKBOARD.x + CORKBOARD.width / 2;
  const { y } = CORKBOARD;

  const items: Pinned[] = [
    {
      map: contributionGraphTexture(),
      width: 0.23,
      height: 0.082,
      x: -0.33,
      y: 0.345,
      tilt: 0.012,
      pin: '#2da44e',
      pinX: 0.085,
    },
    {
      map: indexCardTexture(),
      width: 0.18,
      height: 0.111,
      x: -0.11,
      y: 0.305,
      tilt: 0.04,
      pin: '#d23a3a',
      pinX: 0.045,
    },
    {
      map: cheatSheetTexture(),
      width: 0.17,
      height: 0.234,
      x: -0.37,
      y: 0.125,
      tilt: -0.025,
      pin: '#2f6bd8',
    },
    {
      map: duckPolaroidTexture(),
      width: 0.13,
      height: 0.156,
      x: -0.2,
      y: 0.13,
      tilt: -0.06,
      pin: '#e0b400',
      roughness: 0.45,
      bow: 0.003,
      curl: 0.0015,
    },
    {
      map: gitLogTexture(),
      width: 0.09,
      height: 0.26,
      x: -0.4,
      y: -0.225,
      tilt: 0.022,
      pin: '#e0b400',
      roughness: 0.6,
      bow: 0.006,
      curl: 0.008,
    },
    {
      map: bigOTexture(),
      width: 0.17,
      height: 0.131,
      x: -0.18,
      y: -0.27,
      tilt: -0.03,
      pin: '#2f6bd8',
      pinX: 0.02,
    },
    {
      map: stickerTexture(),
      width: 0.08,
      height: 0.08,
      x: -0.17,
      y: -0.075,
      tilt: 0.2,
      bow: 0,
      curl: 0,
    },
  ];

  items.forEach((item, index) => {
    const material = new MeshStandardMaterial({
      map: item.map,
      roughness: item.roughness ?? 0.85,
      side: DoubleSide,
      alphaTest: 0.5,
    });
    const shape = { bow: item.bow ?? 0.004, curl: item.curl ?? 0.004 };
    const sheet = card(item.width, item.height, material, shape);
    const px = right + item.x;
    const py = y + item.y;
    sheet.position.set(px, py, CORK_Z + 0.002 + index * 0.0012);
    sheet.rotation.z = item.tilt;
    group.add(sheet);
    const shadow = cardShadow(item.width, item.height, shape.curl);
    shadow.position.add(sheet.position).setZ(CORK_Z + 0.0005);
    shadow.rotation.z = item.tilt;
    group.add(shadow);
    if (item.pin) {
      // The pin goes through the top margin, turned with the sheet.
      const along = item.pinX ?? 0;
      const top = item.height / 2 - 0.009;
      sheet.add(place(pushpin(item.pin), along, top, 0.014));
      const spot = pinShadow();
      spot.position.x += along;
      spot.position.y += top;
      spot.position.z = 0.001 + cardHeight(item.width, item.height, along, top, shape);
      sheet.add(spot);
    }
  });

  const notes: [string[], NoteColor, number, number, number][] = [
    [['ship', 'v0.1'], 'pink', -0.065, 0.155, -0.05],
    [['fix flaky', 'test'], 'yellow', -0.275, -0.065, 0.07],
    [['rm -rf', 'node_modules', '(again)'], 'green', -0.065, -0.115, -0.08],
  ];
  notes.forEach(([lines, color, nx, ny, tilt], index) => {
    const note = card(
      0.075,
      0.075,
      new MeshStandardMaterial({
        map: stickyNoteTexture(lines, color, 60 + index),
        roughness: 0.85,
        side: DoubleSide,
      }),
      { bow: 0.004, curl: 0.007 },
    );
    note.position.set(right + nx, y + ny, CORK_Z + 0.004 + index * 0.001);
    note.rotation.z = tilt;
    group.add(note);
    const shadow = cardShadow(0.075, 0.075, 0.007);
    shadow.position.add(note.position).setZ(CORK_Z + 0.0005);
    shadow.rotation.z = tilt;
    group.add(shadow);
  });
  return group;
}
