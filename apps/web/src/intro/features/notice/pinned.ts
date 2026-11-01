import { DoubleSide, Group, MeshStandardMaterial, type Texture } from 'three';

import { CORKBOARD, ROOM } from '@/intro/shared/layout';
import { place } from '@/intro/shared/render/meshes';
import { type NoteColor, stickyNoteTexture } from '@/intro/shared/textures/stickyNote';

import { card, pushpin } from './parts';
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
    { map: stickerTexture(), width: 0.08, height: 0.08, x: -0.17, y: -0.075, tilt: 0.2, bow: 0 },
  ];

  items.forEach((item, index) => {
    const material = new MeshStandardMaterial({
      map: item.map,
      roughness: item.roughness ?? 0.85,
      side: DoubleSide,
      alphaTest: 0.5,
    });
    const sheet = card(item.width, item.height, material, item.bow ?? 0.004);
    const px = right + item.x;
    const py = y + item.y;
    sheet.position.set(px, py, CORK_Z + 0.002 + index * 0.0012);
    sheet.rotation.z = item.tilt;
    group.add(sheet);
    if (item.pin) {
      // The pin goes through the top margin, turned with the sheet.
      const top = item.height / 2 - 0.009;
      const along = item.pinX ?? 0;
      group.add(
        place(
          pushpin(item.pin),
          px + Math.cos(item.tilt) * along - Math.sin(item.tilt) * top,
          py + Math.sin(item.tilt) * along + Math.cos(item.tilt) * top,
          CORK_Z + 0.016 + index * 0.0012,
        ),
      );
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
      0.01,
    );
    note.position.set(right + nx, y + ny, CORK_Z + 0.004 + index * 0.001);
    note.rotation.z = tilt;
    group.add(note);
  });
  return group;
}
