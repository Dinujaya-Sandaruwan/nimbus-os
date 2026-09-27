/**
 * The maze: its layout, which tiles each kind of actor may enter, and the
 * neon walls, traced once along the tile edges into a cached layer.
 */

export const COLS = 28;
export const ROWS = 31;
/** Game units per tile. */
export const TILE = 16;
export const HALF = TILE / 2;
/** Room under the maze for spare lives and the fruit collected. */
export const FOOTER = 24;

/** The row the side tunnels run along. */
export const TUNNEL_ROW = 14;
/** Where the chasers step out of the pen, and where eyes go back in. */
export const DOOR_X = 14 * TILE;
export const DOOR_Y = 11 * TILE + HALF;
/** The middle of the pen, where the chasers wait. */
export const PEN_Y = 14 * TILE + HALF;
/** The Muncher's start, and where the bonus fruit appears. */
export const START_X = 14 * TILE;
export const START_Y = 23 * TILE + HALF;
export const FRUIT_Y = 17 * TILE + HALF;

/**
 * The left half of the maze; the right half mirrors it. `#` wall, `.`
 * pellet, `o` power pellet, a space an empty corridor, `T` the tunnel
 * (slow going for chasers), `=` the pen's door and `P` inside the pen.
 */
const HALF_MAP = [
  '##############',
  '#.........#...',
  '#.###.###.#.##',
  '#o###.###.#.##',
  '#.............',
  '#.###.#.######',
  '#.###.#.....##',
  '#.....###.#.##',
  '#####.###.#.##',
  '#####.###...##',
  '#####.###.####',
  '#####.        ',
  '#####.### ###=',
  '#####.### #PPP',
  'TTTTT.    #PPP',
  '#####.### #PPP',
  '#####.### ####',
  '#####.        ',
  '#####.###.####',
  '#####.###.####',
  '#............#',
  '#.###.###.##.#',
  '#.###.###.##.#',
  '#o.##........ ',
  '##.##.##.#####',
  '##.##.##.#####',
  '#.....##....##',
  '#.#########.##',
  '#.#########.##',
  '#.............',
  '##############',
];

export const LAYOUT: readonly string[] = HALF_MAP.map(
  (row) => row + Array.from(row).reverse().join(''),
);

/** The tile at a column and row; off the sides of the tunnel row is tunnel. */
export function tileAt(col: number, row: number): string {
  if (row === TUNNEL_ROW && (col < 0 || col >= COLS)) return 'T';
  return LAYOUT[row]?.[col] ?? '#';
}

export const isWall = (col: number, row: number) => tileAt(col, row) === '#';

/** Where the Muncher may go: corridors only. */
export function heroCanEnter(col: number, row: number): boolean {
  const tile = tileAt(col, row);
  return tile !== '#' && tile !== '=' && tile !== 'P';
}

export const inTunnel = (col: number, row: number) => tileAt(col, row) === 'T';

/** The pellets at the start of a level: 1 pellet, 2 power pellet. */
export function freshPellets(): Uint8Array {
  const pellets = new Uint8Array(COLS * ROWS);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const tile = tileAt(col, row);
      if (tile === '.') pellets[row * COLS + col] = 1;
      else if (tile === 'o') pellets[row * COLS + col] = 2;
    }
  }
  return pellets;
}

export interface WallPalette {
  /** The glow and outer line. */
  glow: string;
  outer: string;
  inner: string;
  /** Background: centre and edge of the vignette. */
  floor: [string, string];
}

/** A different colour scheme every level, cycling. */
export const PALETTES: readonly WallPalette[] = [
  { glow: '#2d6bff', outer: '#4f8bff', inner: '#b9d0ff', floor: ['#0b1030', '#03040d'] },
  { glow: '#ff2fa8', outer: '#ff5cbe', inner: '#ffc4e8', floor: ['#240a24', '#0b0209'] },
  { glow: '#10d9c0', outer: '#3ce8d0', inner: '#c0fff5', floor: ['#06201f', '#010a0a'] },
  { glow: '#ff8a1f', outer: '#ffa24a', inner: '#ffe0bd', floor: ['#241407', '#0b0602'] },
];

/** The walls flash white when a level is cleared. */
export const FLASH_PALETTE: WallPalette = {
  glow: '#ffffff',
  outer: '#ffffff',
  inner: '#ffffff',
  floor: ['#1a1d2e', '#07080f'],
};

/**
 * Traces the wall outlines `inset` units inside the wall tiles, a quarter
 * tile at a time: straight along an edge, rounded round outside corners
 * and tucked into inside ones.
 */
function tracePath(inset: number): Path2D {
  const path = new Path2D();
  const r = HALF - inset;
  const wall = (col: number, row: number) =>
    // Beyond the edges counts as wall, except where the tunnel leaves.
    col < 0 || col >= COLS ? row !== TUNNEL_ROW : isWall(col, row);
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (!isWall(col, row)) continue;
      const cx = col * TILE + HALF;
      const cy = row * TILE + HALF;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const side = wall(col + sx, row);
          const end = wall(col, row + sy);
          if (side && !end) {
            const y = cy + sy * r;
            path.moveTo(cx, y);
            path.lineTo(cx + sx * HALF, y);
          } else if (!side && end) {
            const x = cx + sx * r;
            path.moveTo(x, cy);
            path.lineTo(x, cy + sy * HALF);
          } else if (!side && !end) {
            path.moveTo(cx + sx * r, cy);
            path.arcTo(cx + sx * r, cy + sy * r, cx, cy + sy * r, r);
          } else if (!wall(col + sx, row + sy)) {
            const x = cx + sx * HALF;
            const y = cy + sy * HALF;
            path.moveTo(x - sx * inset, y);
            path.arcTo(x - sx * inset, y - sy * inset, x, y - sy * inset, inset);
          }
        }
      }
    }
  }
  return path;
}

let outerPath: Path2D | null = null;
let innerPath: Path2D | null = null;

/** Paints the floor, the neon walls and the pen's door. */
export function paintMaze(ctx: CanvasRenderingContext2D, palette: WallPalette): void {
  const width = COLS * TILE;
  const height = ROWS * TILE;
  const floor = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    40,
    width / 2,
    height / 2,
    height * 0.75,
  );
  floor.addColorStop(0, palette.floor[0]);
  floor.addColorStop(1, palette.floor[1]);
  ctx.fillStyle = floor;
  ctx.fillRect(0, 0, width, height + FOOTER);

  // A faint grid on the floor, like a screen's scan lines.
  ctx.fillStyle = 'rgb(255 255 255 / 0.018)';
  for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1);

  outerPath ??= tracePath(3);
  innerPath ??= tracePath(6.5);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Glow first, then the tubes over it.
  ctx.save();
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = palette.glow;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 3.5;
  ctx.stroke(outerPath);
  ctx.stroke(innerPath);
  ctx.restore();

  ctx.strokeStyle = palette.outer;
  ctx.lineWidth = 2;
  ctx.stroke(outerPath);
  ctx.lineWidth = 1.4;
  ctx.stroke(innerPath);
  ctx.strokeStyle = palette.inner;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 0.7;
  ctx.stroke(outerPath);
  ctx.globalAlpha = 1;

  // The door: a glowing pink bar across the pen's opening.
  const doorX = 13 * TILE;
  const doorY = 12 * TILE + HALF - 1.5;
  ctx.save();
  ctx.shadowColor = '#ff7ad9';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffb3ec';
  ctx.fillRect(doorX - 2, doorY, TILE * 2 + 4, 3);
  ctx.restore();
}
