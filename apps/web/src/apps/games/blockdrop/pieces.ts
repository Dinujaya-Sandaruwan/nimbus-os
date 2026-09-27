/**
 * The seven four-block pieces, their rotations and wall kicks (the
 * standard rotation system), and the bag they are drawn from.
 */

export type Kind = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export const KINDS: readonly Kind[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

/** Rotation state: 0 spawn, 1 right (clockwise), 2 upside down, 3 left. */
export type Rotation = 0 | 1 | 2 | 3;

export interface Cell {
  x: number;
  y: number;
}

/** Each piece's colour: the face, a light edge and a dark edge. */
export interface Palette {
  face: string;
  light: string;
  dark: string;
}

export const PALETTES: Record<Kind, Palette> = {
  I: { face: '#22c7e8', light: '#a8f1ff', dark: '#0a7896' },
  O: { face: '#f5c518', light: '#fff1a3', dark: '#a87b00' },
  T: { face: '#a54ee0', light: '#e2b5ff', dark: '#5e1f8f' },
  S: { face: '#46c93a', light: '#b6f5a8', dark: '#1d7a17' },
  Z: { face: '#ec3f4a', light: '#ffb0b4', dark: '#8f1520' },
  J: { face: '#3563ea', light: '#a9c0ff', dark: '#172f8f' },
  L: { face: '#f58a1f', light: '#ffd2a1', dark: '#9c4a00' },
};

/** The blocks of each piece in its spawn state, in a square box. */
const SHAPES: Record<Kind, { size: number; cells: [number, number][] }> = {
  I: {
    size: 4,
    cells: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
  },
  O: {
    size: 4,
    cells: [
      [1, 0],
      [2, 0],
      [1, 1],
      [2, 1],
    ],
  },
  T: {
    size: 3,
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  S: {
    size: 3,
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
    ],
  },
  Z: {
    size: 3,
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
  },
  J: {
    size: 3,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  L: {
    size: 3,
    cells: [
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
};

/** Turns cells a quarter clockwise within a box of `size`. */
function turn(cells: Cell[], size: number): Cell[] {
  return cells.map(({ x, y }) => ({ x: size - 1 - y, y: x }));
}

function rotations(kind: Kind): Cell[][] {
  const { size, cells } = SHAPES[kind];
  const spawn = cells.map(([x, y]) => ({ x, y }));
  // The square piece looks the same every way round and doesn't move.
  if (kind === 'O') return [spawn, spawn, spawn, spawn];
  const right = turn(spawn, size);
  const flip = turn(right, size);
  return [spawn, right, flip, turn(flip, size)];
}

/** The blocks of each piece in each rotation, relative to its box. */
export const CELLS: Record<Kind, Cell[][]> = {
  I: rotations('I'),
  O: rotations('O'),
  T: rotations('T'),
  S: rotations('S'),
  Z: rotations('Z'),
  J: rotations('J'),
  L: rotations('L'),
};

export function cellsOf(kind: Kind, rotation: Rotation): Cell[] {
  return CELLS[kind][rotation] ?? [];
}

export function boxSize(kind: Kind): number {
  return SHAPES[kind].size;
}

/**
 * Offsets tried in turn when a rotation is blocked, as (x right, y up) in
 * the usual notation; keyed by "from" and "to" rotation.
 */
type Kicks = Record<string, [number, number][]>;

const KICKS: Kicks = {
  '01': [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  '10': [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  '12': [
    [0, 0],
    [1, 0],
    [1, -1],
    [0, 2],
    [1, 2],
  ],
  '21': [
    [0, 0],
    [-1, 0],
    [-1, 1],
    [0, -2],
    [-1, -2],
  ],
  '23': [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
  '32': [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  '30': [
    [0, 0],
    [-1, 0],
    [-1, -1],
    [0, 2],
    [-1, 2],
  ],
  '03': [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, -2],
    [1, -2],
  ],
};

const I_KICKS: Kicks = {
  '01': [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  '10': [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  '12': [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
  '21': [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  '23': [
    [0, 0],
    [2, 0],
    [-1, 0],
    [2, 1],
    [-1, -2],
  ],
  '32': [
    [0, 0],
    [-2, 0],
    [1, 0],
    [-2, -1],
    [1, 2],
  ],
  '30': [
    [0, 0],
    [1, 0],
    [-2, 0],
    [1, -2],
    [-2, 1],
  ],
  '03': [
    [0, 0],
    [-1, 0],
    [2, 0],
    [-1, 2],
    [2, -1],
  ],
};

const NO_KICK: [number, number][] = [[0, 0]];

/**
 * The offsets to try for a rotation, in board terms (y down), first to
 * last. The square piece doesn't kick.
 */
export function kicksFor(kind: Kind, from: Rotation, to: Rotation): Cell[] {
  if (kind === 'O') return NO_KICK.map(([x, y]) => ({ x, y }));
  const table = kind === 'I' ? I_KICKS : KICKS;
  return (table[`${from}${to}`] ?? NO_KICK).map(([x, y]) => ({ x, y: -y }));
}

/**
 * The T piece's corners that face the way it points, for telling a full
 * T-spin from a mini one; the other two are behind it.
 */
export const T_FRONT: Record<Rotation, [Cell, Cell]> = {
  0: [
    { x: 0, y: 0 },
    { x: 2, y: 0 },
  ],
  1: [
    { x: 2, y: 0 },
    { x: 2, y: 2 },
  ],
  2: [
    { x: 0, y: 2 },
    { x: 2, y: 2 },
  ],
  3: [
    { x: 0, y: 0 },
    { x: 0, y: 2 },
  ],
};

/** The T piece's four diagonal corners around its centre. */
export const T_CORNERS: readonly Cell[] = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 0, y: 2 },
  { x: 2, y: 2 },
];

/**
 * Deals pieces a bag of all seven at a time in random order, so no piece
 * is ever long in coming.
 */
export class Bag {
  private queue: Kind[] = [];

  /** The next `count` pieces without taking them. */
  peek(count: number): Kind[] {
    while (this.queue.length < count) this.refill();
    return this.queue.slice(0, count);
  }

  next(): Kind {
    if (this.queue.length === 0) this.refill();
    return this.queue.shift() ?? 'T';
  }

  reset(): void {
    this.queue = [];
  }

  private refill(): void {
    const bag = [...KINDS];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = bag[i];
      const b = bag[j];
      if (a === undefined || b === undefined) continue;
      bag[i] = b;
      bag[j] = a;
    }
    this.queue.push(...bag);
  }
}
