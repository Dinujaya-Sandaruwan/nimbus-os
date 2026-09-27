/**
 * Invaders' pixel art: the bitmaps, the colours, and the sprites baked
 * from them once (a crisp copy and a soft glow for each), plus the
 * starfield backdrop and the CRT glass drawn over everything.
 *
 * Bitmap rows use `#` for the body colour, `+` for a lighter shade, `-`
 * for a darker one, `o` for white (eyes, lights) and `.` for nothing.
 */

export type Bitmap = readonly string[];

/** Game area, in art pixels. */
export const W = 224;
export const H = 236;

export const ROW_COLORS = ['#ff5ecf', '#c77dff', '#6f8cff', '#38d6ff', '#ffd23f'] as const;
export const PLAYER_COLOR = '#4cf06f';
export const SAUCER_COLOR = '#ff4b5c';
export const SHOT_COLOR = '#e6fbff';
export const BOMB_COLORS = ['#ffe066', '#ff9df0', '#9df8ff'] as const;
export const BACKGROUND = '#05060e';

/** Top row: a jellyfish with one big eye. */
const JELLY: Bitmap[] = [
  ['...##...', '.######.', '##+oo+##', '##+oo+##', '.######.', '..#..#..', '.#.##.#.', '#......#'],
  ['...##...', '.######.', '##+oo+##', '##+oo+##', '.######.', '..#..#..', '.#....#.', '..#..#..'],
];

/** Middle rows: a shelled beetle with feelers. */
const BEETLE: Bitmap[] = [
  [
    '.#.......#.',
    '..#.....#..',
    '...#####...',
    '.#+++++++#.',
    '##o#####o##',
    '.#########.',
    '#.#.#.#.#.#',
    '.#.......#.',
  ],
  [
    '#.........#',
    '.#.......#.',
    '...#####...',
    '.#+++++++#.',
    '##o#####o##',
    '.#########.',
    '.#.#.#.#.#.',
    '#.........#',
  ],
];

/** Bottom rows: a capped walker with a visor. */
const WALKER: Bitmap[] = [
  [
    '...######...',
    '.##++++++##.',
    '############',
    '##-oo##oo-##',
    '############',
    '..#.#..#.#..',
    '.#..#..#..#.',
    '#....##....#',
  ],
  [
    '...######...',
    '.##++++++##.',
    '############',
    '##-oo##oo-##',
    '############',
    '..#.#..#.#..',
    '..#..##..#..',
    '.#........#.',
  ],
];

/** The three species, top to bottom, with their points. */
export const SPECIES: readonly Bitmap[][] = [JELLY, BEETLE, WALKER];
export const SPECIES_POINTS = [30, 20, 10] as const;
/** Which species fills each of the five rows. */
export const ROW_SPECIES = [0, 1, 1, 2, 2] as const;

export const PLAYER: Bitmap = [
  '......#......',
  '......#......',
  '....##+##....',
  '..###+++###..',
  '.###########.',
  '#############',
  '#-#-#-#-#-#-#',
  '.###########.',
];

const PLAYER_BOOM: Bitmap[] = [
  [
    '....#.....#....',
    '.#.....#.....#.',
    '...#..#.#..#...',
    '......###......',
    '..#.#######.#..',
    '.#############.',
    '#.###########.#',
    '###############',
  ],
  [
    '.#.....#.....#.',
    '....#.....#....',
    '.......#.......',
    '..#...#.#...#..',
    '...#.#####.#...',
    '.#..#######..#.',
    '..###########..',
    '#.#############',
  ],
];

export const SAUCER: Bitmap[] = [
  [
    '.....######.....',
    '...##++++++##...',
    '..############..',
    '.##o##o##o##o##.',
    '################',
    '..###......###..',
    '...#........#...',
  ],
  [
    '.....######.....',
    '...##++++++##...',
    '..############..',
    '.#o##o#oo#o##o#.',
    '################',
    '..###......###..',
    '...#........#...',
  ],
];

export const ALIEN_BOOM: Bitmap = [
  '......#......',
  '..#...#...#..',
  '...#.....#...',
  '.....#.#.....',
  '##..#...#..##',
  '.....#.#.....',
  '...#.....#...',
  '..#...#...#..',
];

/** A shot bursting on a shield or the top; also the crater it leaves. */
export const SHOT_BOOM: Bitmap = [
  '#..#..#.',
  '.#....#.',
  '..####..',
  '.######.',
  '#.####.#',
  '..#..#..',
  '.#....#.',
  '#..#...#',
];

/** The crater a bomb leaves. */
export const BOMB_SPLAT: Bitmap = [
  '.#..#.',
  '#.##..',
  '.####.',
  '######',
  '.####.',
  '#.##.#',
  '..#..#',
  '#..#..',
];

const SHOT: Bitmap = ['#', '#', '#', '#'];

/** Three kinds of bomb: a slow plunger, a zig-zag and a fast bolt. */
export const BOMBS: Bitmap[][] = [
  [
    ['.#.', '###', '.#.', '.#.', '.#.', '.#.', '.#.'],
    ['.#.', '.#.', '.#.', '###', '.#.', '.#.', '.#.'],
    ['.#.', '.#.', '.#.', '.#.', '.#.', '###', '.#.'],
    ['.#.', '.#.', '.#.', '###', '.#.', '.#.', '.#.'],
  ],
  [
    ['#..', '.#.', '..#', '.#.', '#..', '.#.', '..#'],
    ['.#.', '..#', '.#.', '#..', '.#.', '..#', '.#.'],
    ['..#', '.#.', '#..', '.#.', '..#', '.#.', '#..'],
    ['.#.', '#..', '.#.', '..#', '.#.', '#..', '.#.'],
  ],
  [
    ['.#.', '###', '.#.', '.#.', '.#.', '.#.', '.#.'],
    ['#.#', '.#.', '#.#', '.#.', '.#.', '.#.', '.#.'],
  ],
];
export const BOMB_W = 3;
export const BOMB_H = 7;

export const SHIELD: Bitmap = [
  '....##############....',
  '...################...',
  '..##################..',
  '.####################.',
  '######################',
  '######################',
  '######################',
  '######################',
  '######################',
  '######################',
  '######################',
  '######################',
  '#######........#######',
  '######..........######',
  '#####............#####',
  '#####............#####',
];

export const solid = (bitmap: Bitmap, x: number, y: number): boolean => {
  const c = bitmap[y]?.[x];
  return c !== undefined && c !== '.';
};

export const widthOf = (bitmap: Bitmap): number => bitmap[0]?.length ?? 0;

/** Mixes a #rrggbb colour toward white (amount > 0) or black (< 0). */
export function shade(hex: string, amount: number): string {
  const value = parseInt(hex.slice(1), 16);
  const target = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  const mix = (c: number) => Math.round(c + (target - c) * t);
  return `rgb(${mix((value >> 16) & 255)} ${mix((value >> 8) & 255)} ${mix(value & 255)})`;
}

function pixelColor(c: string, color: string): string {
  if (c === '+') return shade(color, 0.45);
  if (c === '-') return shade(color, -0.5);
  if (c === 'o') return '#ffffff';
  return color;
}

/** Canvas pixels per art pixel in a baked sprite. */
const RES = 8;
/** Art pixels of glow around a sprite, and the glow's resolution. */
export const GLOW_PAD = 4;
const GLOW_RES = 4;

export interface Sprite {
  image: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  w: number;
  h: number;
}

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

/** Bakes a bitmap in one colour: a crisp copy lit from above, and its glow. */
function bake(bitmap: Bitmap, color: string): Sprite {
  const w = widthOf(bitmap);
  const h = bitmap.length;
  const image = canvas(w * RES, h * RES);
  const ctx = image.getContext('2d');
  if (ctx) {
    bitmap.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const c = row[x] ?? '.';
        if (c === '.') continue;
        ctx.fillStyle = pixelColor(c, color);
        ctx.fillRect(x * RES, y * RES, RES, RES);
      }
    });
    // Brighter at the top, like a phosphor lit by the beam.
    ctx.globalCompositeOperation = 'source-atop';
    const light = ctx.createLinearGradient(0, 0, 0, h * RES);
    light.addColorStop(0, 'rgb(255 255 255 / 0.22)');
    light.addColorStop(0.5, 'rgb(255 255 255 / 0)');
    light.addColorStop(1, 'rgb(0 0 0 / 0.18)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w * RES, h * RES);
  }

  const glow = canvas((w + GLOW_PAD * 2) * GLOW_RES, (h + GLOW_PAD * 2) * GLOW_RES);
  const g = glow.getContext('2d');
  if (g) {
    // Only the blurred shadow lands on the canvas: the shapes are drawn
    // far off to the left and their shadow is thrown back into view.
    const away = glow.width + 100;
    g.shadowColor = color;
    g.shadowBlur = GLOW_RES * 3;
    g.shadowOffsetX = away;
    g.fillStyle = color;
    g.beginPath();
    bitmap.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '.') continue;
        g.rect((x + GLOW_PAD) * GLOW_RES - away, (y + GLOW_PAD) * GLOW_RES, GLOW_RES, GLOW_RES);
      }
    });
    g.fill();
    g.fill();
  }
  return { image, glow, w, h };
}

/** Every sprite the game draws, baked on first use. */
export interface Art {
  /** By row, then animation frame. */
  aliens: Sprite[][];
  /** An alien bursting, in each row's colour. */
  alienBooms: Sprite[];
  saucer: Sprite[];
  saucerBoom: Sprite;
  player: Sprite;
  playerBoom: Sprite[];
  shot: Sprite;
  shotBoom: Sprite;
  /** By kind, then frame. */
  bombs: Sprite[][];
  bombBooms: Sprite[];
}

export function bakeArt(): Art {
  return {
    aliens: ROW_COLORS.map((color, row) =>
      (SPECIES[ROW_SPECIES[row] ?? 0] ?? []).map((frame) => bake(frame, color)),
    ),
    alienBooms: ROW_COLORS.map((color) => bake(ALIEN_BOOM, color)),
    saucer: SAUCER.map((frame) => bake(frame, SAUCER_COLOR)),
    saucerBoom: bake(PLAYER_BOOM[1] ?? ALIEN_BOOM, SAUCER_COLOR),
    player: bake(PLAYER, PLAYER_COLOR),
    playerBoom: PLAYER_BOOM.map((frame) => bake(frame, PLAYER_COLOR)),
    shot: bake(SHOT, SHOT_COLOR),
    shotBoom: bake(SHOT_BOOM, '#ff8a65'),
    bombs: BOMBS.map((frames, kind) =>
      frames.map((frame) => bake(frame, BOMB_COLORS[kind] ?? SHOT_COLOR)),
    ),
    bombBooms: BOMB_COLORS.map((color) => bake(SHOT_BOOM, color)),
  };
}

export function drawSprite(ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number) {
  ctx.drawImage(sprite.image, x, y, sprite.w, sprite.h);
}

export function drawGlow(ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number) {
  ctx.drawImage(
    sprite.glow,
    x - GLOW_PAD,
    y - GLOW_PAD,
    sprite.w + GLOW_PAD * 2,
    sprite.h + GLOW_PAD * 2,
  );
}

/** A small seeded random source, so the sky is the same every time. */
export function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Deep space: a dark gradient, faint nebulae, stars and a lit horizon. */
export function paintBackdrop(ctx: CanvasRenderingContext2D, ground: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#04050d');
  sky.addColorStop(0.6, '#080b1c');
  sky.addColorStop(1, '#0b0d1c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  const nebula = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  nebula(52, 70, 90, 'rgb(120 40 160 / 0.13)');
  nebula(180, 130, 110, 'rgb(30 70 170 / 0.12)');
  nebula(120, 30, 60, 'rgb(200 60 120 / 0.06)');

  const random = seeded(11);
  for (let i = 0; i < 170; i++) {
    const x = random() * W;
    const y = random() * (ground - 4);
    const size = random() < 0.9 ? 0.5 : 1;
    const warm = random() < 0.3;
    ctx.fillStyle = warm
      ? `rgb(255 220 190 / ${0.2 + random() * 0.5})`
      : `rgb(200 220 255 / ${0.2 + random() * 0.5})`;
    ctx.fillRect(x, y, size, size);
  }

  // Below the ground line: a dim, faintly green strip.
  const floor = ctx.createLinearGradient(0, ground, 0, H);
  floor.addColorStop(0, 'rgb(40 180 90 / 0.14)');
  floor.addColorStop(1, 'rgb(10 30 20 / 0.3)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, ground, W, H - ground);
}

/** The CRT's glass: scanlines, a soft reflection and dark corners. */
export function paintGlass(ctx: CanvasRenderingContext2D): void {
  const scale = ctx.getTransform().a;
  ctx.save();
  // Scanlines are drawn in screen pixels so they stay fine at any size.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const spacing = Math.max(2, Math.round(scale / 1.5));
  ctx.fillStyle = 'rgb(0 0 0 / 0.2)';
  for (let y = 0; y < H * scale; y += spacing) ctx.fillRect(0, y, W * scale, 1);
  ctx.restore();

  const shine = ctx.createLinearGradient(0, 0, 0, H * 0.45);
  shine.addColorStop(0, 'rgb(255 255 255 / 0.05)');
  shine.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = shine;
  ctx.fillRect(0, 0, W, H * 0.45);

  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8);
  vignette.addColorStop(0, 'rgb(0 0 0 / 0)');
  vignette.addColorStop(1, 'rgb(0 0 0 / 0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}
