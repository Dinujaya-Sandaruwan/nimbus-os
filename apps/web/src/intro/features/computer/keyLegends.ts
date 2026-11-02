import { type BufferGeometry, type Matrix4, PlaneGeometry } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';

/** What is printed on each key, row by row in layout order; '' leaves a key blank. */
export const LEGENDS: string[][] = [
  ['Esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'].concat([
    'PrtSc',
    'ScrLk',
    'Pause',
  ]),
  ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'Backspace'].concat([
    'Ins',
    'Home',
    'PgUp',
  ]),
  ['Tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\', 'Del', 'End', 'PgDn'],
  ['Caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'Enter'],
  ['Shift', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'Shift', '↑'],
  ['Ctrl', 'Win', 'Alt', '', 'Alt', 'Fn', 'Menu', 'Ctrl', '←', '↓', '→'],
];

/** Ink colour for a legend on each keycap colour: dye-sublimated, never pure black or white. */
const INK = { alpha: '#3b3a3d', modifier: '#e7e1d5', accent: '#f1e6d6' } as const;
export type Ink = keyof typeof INK;

export interface LegendCap {
  text: string;
  ink: Ink;
  /** Size of the printable area of the keycap's top, in metres. */
  width: number;
  depth: number;
  /** Height of the dished top at `x` across the cap, in the cap's own frame. */
  surface: (x: number) => number;
  /** Places the cap (and so its legend). */
  matrix: Matrix4;
}

/** Texels across a cap top's depth: enough that a word stays sharp from a seat away. */
const CELL = 128;
const ATLAS = 2048;

/**
 * Prints every legend into one atlas, each in a cell shaped like its key top,
 * and returns one flat quad per key mapped to its cell, ready to merge. The
 * atlas is only as tall as its rows of cells need (to a power of two).
 */
export function buildLegends(caps: LegendCap[]) {
  const cells: { cap: LegendCap; cx: number; cy: number; cellWidth: number }[] = [];
  let cx = 0;
  let cy = 0;
  for (const cap of caps) {
    if (!cap.text) continue;
    const cellWidth = Math.round((CELL * cap.width) / cap.depth);
    if (cx + cellWidth > ATLAS) {
      cx = 0;
      cy += CELL;
    }
    cells.push({ cap, cx, cy, cellWidth });
    cx += cellWidth;
  }
  const tall = Math.min(ATLAS, 2 ** Math.ceil(Math.log2(cy + CELL)));
  const { canvas, ctx } = createCanvas(ATLAS, tall);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const quads: BufferGeometry[] = [];
  for (const { cap, cx, cy, cellWidth } of cells) {
    const single = cap.text.length === 1;
    // Letters and digits sit large in the middle; words are smaller, like a
    // real set, but bold enough to stay crisp once mipmapped.
    const size = single ? 52 : cap.text.length > 4 ? 30 : 34;
    ctx.font = `${single ? 500 : 650} ${size}px "Inter Variable", sans-serif`;
    ctx.fillStyle = INK[cap.ink];
    ctx.fillText(cap.text, cx + cellWidth / 2, cy + CELL / 2 + 2);

    // Bent into the dish, a hair above it, so the print lies on the curved top.
    const quad = new PlaneGeometry(cap.width, cap.depth, Math.ceil(cap.width / 0.0015), 1);
    quad.rotateX(-Math.PI / 2);
    const position = quad.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      position.setY(i, cap.surface(position.getX(i)) + 0.00004);
    }
    const uv = quad.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const u = (cx + uv.getX(i) * cellWidth) / ATLAS;
      const v = 1 - (cy + (1 - uv.getY(i)) * CELL) / tall;
      uv.setXY(i, u, v);
    }
    quad.computeVertexNormals();
    quads.push(quad.applyMatrix4(cap.matrix));
  }
  const texture = canvasTexture(canvas);
  texture.anisotropy = 16;
  return { quads, texture };
}
