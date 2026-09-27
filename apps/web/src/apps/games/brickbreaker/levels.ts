/**
 * Brick Breaker's playfield measurements and its hand-made walls of bricks.
 * Each layout is 14 columns wide, one string per row:
 *
 *   .  empty       o  plain brick, coloured by its row
 *   t  tough (2)   T  tough (3)     m  metal, never breaks
 *   x  explosive, takes its neighbours with it
 */

export const WIDTH = 640;
export const HEIGHT = 560;
/** Thickness of the frame round the sides and top. */
export const WALL = 12;
export const COLS = 14;
export const BRICK_W = (WIDTH - WALL * 2) / COLS;
export const BRICK_H = 22;
/** Room above the bricks for the ball to rattle about in. */
export const GRID_TOP = WALL + 44;
export const GRID_ROWS = 12;

export type BrickKind = 'normal' | 'tough' | 'metal' | 'explosive';

export interface Brick {
  kind: BrickKind;
  /** Hits left; a metal brick never runs out. */
  hits: number;
  /** Hits it started with, so its cracks show how far it's gone. */
  max: number;
  row: number;
  col: number;
  x: number;
  y: number;
  /** Light, body and dark shades. */
  shade: Shade;
  /** Seeds the cracks, so each brick breaks its own way. */
  seed: number;
}

export interface Shade {
  light: string;
  base: string;
  dark: string;
}

/** Plain bricks by row, top to bottom: a rainbow of glazed tiles. */
export const ROW_SHADES: Shade[] = [
  { light: '#ff9aa8', base: '#f0445e', dark: '#8f1830' },
  { light: '#ffc08a', base: '#f57c2b', dark: '#93400d' },
  { light: '#fff09a', base: '#f2c330', dark: '#8f6a08' },
  { light: '#b8f59a', base: '#5cc93c', dark: '#246f14' },
  { light: '#9af0f0', base: '#2cb9c4', dark: '#0e5f69' },
  { light: '#a8c4ff', base: '#4a7cf0', dark: '#1c3a8f' },
  { light: '#d6afff', base: '#9a5cf0', dark: '#4b2090' },
  { light: '#ffb0e4', base: '#e0529f', dark: '#7c1b56' },
];

export const TOUGH_SHADE: Shade = { light: '#dfe7ef', base: '#8e9fb1', dark: '#434f5d' };
export const METAL_SHADE: Shade = { light: '#fff6cf', base: '#c9a646', dark: '#6b5317' };
export const EXPLOSIVE_SHADE: Shade = { light: '#ff8a6a', base: '#b3261e', dark: '#4a0a07' };

interface Layout {
  name: string;
  rows: string[];
}

export const LAYOUTS: Layout[] = [
  {
    name: 'First Light',
    rows: [
      '..............',
      'oooooooooooooo',
      'oooooooooooooo',
      'oooooooooooooo',
      'oooooooooooooo',
      'oooooooooooooo',
      'oooooooooooooo',
    ],
  },
  {
    name: 'Pyramid',
    rows: [
      '......tt......',
      '.....oooo.....',
      '....oooooo....',
      '...oooxxooo...',
      '..oooooooooo..',
      '.oooooooooooo.',
      'tttttttttttttt',
    ],
  },
  {
    name: 'Diamond',
    rows: [
      '......oo......',
      '.....oooo.....',
      '....ooTToo....',
      '...oooxxooo...',
      '..ooooxxoooo..',
      '...oooxxooo...',
      '....ooTToo....',
      '.....oooo.....',
      '......oo......',
    ],
  },
  {
    name: 'Fortress',
    rows: [
      'tttttttttttttt',
      'm.oooooooooo.m',
      'm.oxooooooxo.m',
      'm.oooooooooo.m',
      'm.oooTTTTooo.m',
      'm.oooooooooo.m',
      'mmm...mm...mmm',
    ],
  },
  {
    name: 'Colonnade',
    rows: [
      'oo.oo.oo.oo.oo',
      'tt.tt.tt.tt.tt',
      'oo.oo.oo.oo.oo',
      'xo.ox.oo.xo.ox',
      'oo.oo.oo.oo.oo',
      'oo.oo.oo.oo.oo',
      'mm.mm.mm.mm.mm',
    ],
  },
  {
    name: 'Chain Reaction',
    rows: [
      'TTTTTTTTTTTTTT',
      'oxooxooxooxoox',
      'oooooooooooooo',
      'tttttttttttttt',
      'xooxooxooxooxo',
      'oooooooooooooo',
      'm.m.m.mm.m.m.m',
    ],
  },
  {
    name: 'Space Station',
    rows: [
      '.mmmmmmmmmmmm.',
      '.xTTTTTTTTTTx.',
      '.oooooooooooo.',
      '.oo..oooo..oo.',
      '.oooooooooooo.',
      '..tttttttttt..',
      'm............m',
      '....oooooo....',
    ],
  },
];

/** The bricks of a level, and a grid to find them by cell. */
export function buildLevel(index: number): {
  name: string;
  bricks: Brick[];
  grid: (Brick | null)[];
} {
  const layout = LAYOUTS[index % LAYOUTS.length] ?? { name: '', rows: [] };
  const grid: (Brick | null)[] = Array.from({ length: COLS * GRID_ROWS }, () => null);
  const bricks: Brick[] = [];
  layout.rows.slice(0, GRID_ROWS).forEach((line, row) => {
    for (let col = 0; col < COLS; col++) {
      const kind = KINDS[line.charAt(col)];
      if (!kind) continue;
      const hits = kind === 'tough' ? (line.charAt(col) === 'T' ? 3 : 2) : 1;
      const brick: Brick = {
        kind,
        hits,
        max: hits,
        row,
        col,
        x: WALL + col * BRICK_W,
        y: GRID_TOP + row * BRICK_H,
        shade: shadeFor(kind, row),
        seed: (row * 31 + col * 17 + index * 7) % 97,
      };
      grid[row * COLS + col] = brick;
      bricks.push(brick);
    }
  });
  return { name: layout.name, bricks, grid };
}

const KINDS: Partial<Record<string, BrickKind>> = {
  o: 'normal',
  t: 'tough',
  T: 'tough',
  m: 'metal',
  x: 'explosive',
};

function shadeFor(kind: BrickKind, row: number): Shade {
  if (kind === 'tough') return TOUGH_SHADE;
  if (kind === 'metal') return METAL_SHADE;
  if (kind === 'explosive') return EXPLOSIVE_SHADE;
  return ROW_SHADES[row % ROW_SHADES.length] ?? TOUGH_SHADE;
}
