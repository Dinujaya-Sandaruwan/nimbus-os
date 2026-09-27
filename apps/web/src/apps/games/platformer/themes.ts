/**
 * How each world looks: a dithered sky, two parallax strips (far and
 * near) that repeat sideways, and the terrain, all painted pixel by pixel
 * at their true size once and then copied, scaled up without smoothing.
 */
import type { ThemeId } from './levels';
import { PLATFORM_HEIGHT, PLATFORM_WIDTH, T, TILE, isDynamic, type World } from './world';

export const VIEW_W = 384;
export const VIEW_H = 216;
/** Parallax strips repeat every this many units. */
export const STRIP_W = 512;
export const STRIP_H = VIEW_H + 24;

type Ctx = CanvasRenderingContext2D;
type Sprite = HTMLCanvasElement;

/** A repeatable 0–1 value for a cell, so the scenery is the same every time. */
export function hash(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function paint(width: number, height: number, draw: (ctx: Ctx) => void): Sprite {
  const sprite = document.createElement('canvas');
  sprite.width = width;
  sprite.height = height;
  const ctx = sprite.getContext('2d');
  if (ctx) draw(ctx);
  return sprite;
}

function rect(ctx: Ctx, color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** A filled pixel disc. */
function disc(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  ctx.fillStyle = color;
  for (let dy = -Math.ceil(r); dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2 + 1, 1);
  }
}

/** A lumpy pixel cloud: a light body over a shaded copy. */
function cloud(ctx: Ctx, x: number, y: number, size: number, light: string, shade: string) {
  const puffs: [number, number, number][] = [
    [0, 0, 1],
    [-0.9, 0.35, 0.7],
    [0.95, 0.3, 0.75],
    [-0.35, -0.35, 0.8],
    [0.45, -0.3, 0.7],
  ];
  for (const [dx, dy, r] of puffs) disc(ctx, x + dx * size, y + dy * size + 2, r * size, shade);
  for (const [dx, dy, r] of puffs) disc(ctx, x + dx * size, y + dy * size, r * size, light);
}

/** A ridge line that repeats every STRIP_W: a sum of whole-period waves. */
function ridge(x: number, waves: [number, number, number][]): number {
  let y = 0;
  for (const [cycles, amp, phase] of waves) {
    y += Math.sin((x / STRIP_W) * Math.PI * 2 * cycles + phase) * amp;
  }
  return y;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** A vertical gradient through `stops`, ordered-dithered to 12-step colour. */
function ditherSky(stops: string[]): Sprite {
  return paint(VIEW_W, VIEW_H, (ctx) => {
    const image = ctx.createImageData(VIEW_W, VIEW_H);
    const colors = stops.map(rgb);
    for (let y = 0; y < VIEW_H; y++) {
      const t = (y / (VIEW_H - 1)) * (colors.length - 1);
      const i = Math.min(colors.length - 2, Math.floor(t));
      const a = colors[i] ?? [0, 0, 0];
      const b = colors[i + 1] ?? a;
      const f = t - i;
      for (let x = 0; x < VIEW_W; x++) {
        const threshold = ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) / 16 - 0.5) * 12;
        const at = (y * VIEW_W + x) * 4;
        for (let c = 0; c < 3; c++) {
          const value = (a[c] ?? 0) + ((b[c] ?? 0) - (a[c] ?? 0)) * f + threshold;
          image.data[at + c] = Math.max(0, Math.min(255, Math.round(value / 12) * 12));
        }
        image.data[at + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  });
}

export interface Theme {
  id: ThemeId;
  /** Behind the canvas and the heads-up bar. */
  backdrop: string;
  sky: Sprite;
  far: Sprite;
  near: Sprite;
  /** How fast each strip scrolls with the camera. */
  farSpeed: number;
  nearSpeed: number;
  brick: Sprite;
  platform: Sprite;
  /** Animation frames of a liquid's surface tile, or none. */
  surface: Sprite[];
  lava: boolean;
  /** Colours of the small flag and bits of broken brick. */
  debris: string[];
}

interface Look {
  backdrop: string;
  sky: string[];
  far: (ctx: Ctx) => void;
  near: (ctx: Ctx) => void;
  farSpeed: number;
  nearSpeed: number;
  /** Ground: body, dark body, speckle, top, top light, top dark. */
  ground: [string, string, string, string, string, string];
  /** Hard block: face, light edge, dark edge. */
  hard: [string, string, string];
  /** Brick: face, mortar, light. */
  brick: [string, string, string];
  /** Liquid: surface light, body, deep. */
  liquid: [string, string, string] | null;
  lava: boolean;
  debris: string[];
}

const LOOKS: Record<ThemeId, Look> = {
  meadow: {
    backdrop: '#1d3b5c',
    sky: ['#4fa8f0', '#86c8f8', '#c2e6fc', '#eef9ff'],
    farSpeed: 0.15,
    nearSpeed: 0.4,
    far(ctx) {
      for (let i = 0; i < 5; i++) {
        cloud(
          ctx,
          40 + i * 104 + hash(i, 1) * 40,
          26 + hash(i, 2) * 40,
          9 + hash(i, 3) * 6,
          '#ffffff',
          '#cfe4f7',
        );
      }
      for (let x = 0; x < STRIP_W; x++) {
        const top = Math.round(
          118 +
            ridge(x, [
              [2, 22, 0.3],
              [5, 9, 1.2],
              [11, 3, 2],
            ]),
        );
        rect(ctx, '#8ea9d9', x, top, 1, STRIP_H - top);
        const slope =
          top -
          Math.round(
            118 +
              ridge(x - 1, [
                [2, 22, 0.3],
                [5, 9, 1.2],
                [11, 3, 2],
              ]),
          );
        if (slope > 0) rect(ctx, '#7a93c6', x, top, 1, STRIP_H - top);
        if (top < 104)
          rect(ctx, slope > 0 ? '#c9d8f2' : '#eef4ff', x, top, 1, Math.min(6, 104 - top));
      }
      for (let x = 0; x < STRIP_W; x++) {
        const top = Math.round(
          160 +
            ridge(x, [
              [3, 8, 2.1],
              [7, 4, 0.5],
            ]),
        );
        rect(ctx, '#9cc6e0', x, top, 1, STRIP_H - top);
      }
    },
    near(ctx) {
      const wave: [number, number, number][] = [
        [2, 16, 1],
        [4, 8, 2.4],
        [9, 3, 0.2],
      ];
      for (let x = 0; x < STRIP_W; x++) {
        const top = Math.round(170 + ridge(x, wave));
        rect(ctx, '#5aa84a', x, top, 1, STRIP_H - top);
        rect(ctx, '#78c25c', x, top, 1, 2);
        for (let y = top + 8; y < STRIP_H; y += 7) {
          if (hash(x >> 2, y) < 0.3) rect(ctx, '#4d9640', x, y, 1, 1);
        }
      }
      for (let i = 0; i < 9; i++) {
        const x = Math.round((i + hash(i, 9) * 0.6) * (STRIP_W / 9));
        const top = Math.round(170 + ridge(x, wave));
        rect(ctx, '#5a3a22', x - 1, top - 8, 3, 9);
        disc(ctx, x, top - 14, 8, '#2f7a3a');
        disc(ctx, x - 2, top - 16, 6, '#3f9447');
        disc(ctx, x - 3, top - 18, 2, '#62b862');
      }
    },
    ground: ['#9a5b2e', '#7a4420', '#b27040', '#62c048', '#a4e67c', '#3a8a30'],
    hard: ['#a4a6b8', '#d8dae6', '#62647a'],
    brick: ['#c8643c', '#6e2e1a', '#ea8a5a'],
    liquid: ['#a8dcff', '#3a8ee0', '#23599e'],
    lava: false,
    debris: ['#c8643c', '#ea8a5a', '#6e2e1a'],
  },
  cave: {
    backdrop: '#140e22',
    sky: ['#120c1e', '#1e1530', '#2c1f44', '#3a2a55'],
    farSpeed: 0.2,
    nearSpeed: 0.45,
    far(ctx) {
      for (let x = 0; x < STRIP_W; x++) {
        const drip = Math.round(
          34 +
            ridge(x, [
              [7, 14, 0.4],
              [13, 9, 1.9],
              [29, 5, 0.7],
            ]),
        );
        rect(ctx, '#241a36', x, 0, 1, drip);
        const rise = Math.round(
          190 +
            ridge(x, [
              [5, 16, 2.2],
              [17, 7, 0.1],
            ]),
        );
        rect(ctx, '#271c3b', x, rise, 1, STRIP_H - rise);
      }
    },
    near(ctx) {
      for (let i = 0; i < 4; i++) {
        const x = i * 128 + Math.round(hash(i, 4) * 40);
        const width = 26 + Math.round(hash(i, 5) * 14);
        for (let dx = 0; dx < width; dx++) {
          const edge = Math.min(dx, width - 1 - dx);
          const bulge = Math.round(Math.sin((dx / width) * Math.PI) * 3);
          rect(ctx, edge < 2 ? '#2b203f' : '#35284c', x + dx - bulge, 0, 1, STRIP_H);
        }
        const cy = 60 + Math.round(hash(i, 6) * 90);
        const glow = ctx.createRadialGradient(x + width / 2, cy, 0, x + width / 2, cy, 34);
        glow.addColorStop(0, 'rgb(110 240 255 / 0.35)');
        glow.addColorStop(1, 'rgb(110 240 255 / 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x + width / 2 - 34, cy - 34, 68, 68);
        for (let k = 0; k < 4; k++) {
          const cx = x + width / 2 - 6 + k * 4;
          const h = 4 + Math.round(hash(i, k) * 7);
          rect(ctx, '#3fb8d8', cx, cy - h, 3, h + 2);
          rect(ctx, '#aef6ff', cx, cy - h, 1, h);
        }
      }
    },
    ground: ['#54456c', '#40345a', '#6a5a86', '#4f8f5a', '#7ccf86', '#2f5f3a'],
    hard: ['#7a5aa0', '#b18ad6', '#3e2c58'],
    brick: ['#6c5c8c', '#2e2442', '#9486b4'],
    liquid: ['#8af0e6', '#1f7a84', '#12464e'],
    lava: false,
    debris: ['#6c5c8c', '#9486b4', '#2e2442'],
  },
  sky: {
    backdrop: '#2a5a9a',
    sky: ['#3a8ef0', '#6cb4fa', '#a8d6ff', '#ffe6c4'],
    farSpeed: 0.1,
    nearSpeed: 0.3,
    far(ctx) {
      disc(ctx, 330, 44, 16, '#fff6c8');
      disc(ctx, 330, 44, 13, '#ffffff');
      for (let x = 0; x < STRIP_W; x += 12) {
        const y =
          176 +
          Math.round(
            ridge(x, [
              [3, 8, 0.5],
              [7, 5, 2],
            ]),
          );
        cloud(ctx, x, y, 12 + hash(x, 3) * 5, '#f6fbff', '#d4e6fa');
      }
      rect(ctx, '#f6fbff', 0, 192, STRIP_W, STRIP_H - 192);
    },
    near(ctx) {
      for (let i = 0; i < 3; i++) {
        const x = 60 + i * 170 + Math.round(hash(i, 7) * 40);
        const y = 90 + Math.round(hash(i, 8) * 60);
        const w = 34 + Math.round(hash(i, 9) * 20);
        for (let dx = 0; dx < w; dx++) {
          const depth = Math.round(Math.sin((dx / w) * Math.PI) * (w * 0.45));
          rect(ctx, '#9bc6ec', x + dx, y + 3, 1, depth);
          rect(ctx, '#b8dafa', x + dx, y, 1, 3);
        }
        rect(ctx, 'rgb(255 255 255 / 0.5)', x + Math.round(w * 0.6), y + 6, 2, 40);
      }
      for (let i = 0; i < 6; i++) {
        cloud(
          ctx,
          i * 86 + hash(i, 11) * 40,
          40 + hash(i, 12) * 60,
          5 + hash(i, 13) * 4,
          '#ffffff',
          '#e0eeff',
        );
      }
    },
    ground: ['#eef5ff', '#c6d8f2', '#ffffff', '#ffffff', '#ffffff', '#b4cbee'],
    hard: ['#f0c850', '#fff0a0', '#b08820'],
    brick: ['#e8dcc0', '#a89878', '#fffaf0'],
    liquid: null,
    lava: false,
    debris: ['#e8dcc0', '#fffaf0', '#a89878'],
  },
  castle: {
    backdrop: '#1a0a10',
    sky: ['#12060c', '#2a0a12', '#4a1210', '#7a2410'],
    farSpeed: 0.15,
    nearSpeed: 0.4,
    far(ctx) {
      for (let i = 0; i < 5; i++) {
        const x = i * 104 + Math.round(hash(i, 1) * 30);
        const w = 20 + Math.round(hash(i, 2) * 14);
        const top = 70 + Math.round(hash(i, 3) * 50);
        rect(ctx, '#2a0e16', x, top, w, STRIP_H - top);
        for (let k = 0; k < w; k += 6) rect(ctx, '#2a0e16', x + k, top - 4, 3, 4);
        for (let r = 0; r < 3; r++) {
          const y = top + 12 + r * 22;
          if (hash(i, r) < 0.7) rect(ctx, '#ffb347', x + Math.round(w / 2) - 1, y, 2, 4);
        }
      }
      for (let x = 0; x < STRIP_W; x++) {
        const top = Math.round(
          178 +
            ridge(x, [
              [4, 6, 0.3],
              [9, 3, 1],
            ]),
        );
        rect(ctx, '#200a10', x, top, 1, STRIP_H - top);
      }
    },
    near(ctx) {
      for (let i = 0; i < 4; i++) {
        const x = i * 128 + 10;
        rect(ctx, '#3a2028', x, 0, 22, STRIP_H);
        rect(ctx, '#4a2a32', x + 2, 0, 3, STRIP_H);
        for (let y = 8; y < STRIP_H; y += 12) rect(ctx, '#2e181f', x, y, 22, 1);
        // An arch to the next pillar, and a banner.
        for (let dx = 22; dx < 128; dx++) {
          const t = (dx - 22) / 106;
          const sag = Math.round(Math.sin(t * Math.PI) * 18);
          rect(ctx, '#321a22', x + dx, 0, 1, 22 - sag);
        }
        rect(ctx, '#8a1a22', x + 60, 22, 14, 40);
        rect(ctx, '#b82a30', x + 61, 22, 12, 36);
        rect(ctx, '#e8b040', x + 65, 32, 4, 8);
        for (let k = 0; k < 7; k++) rect(ctx, '#8a1a22', x + 60 + k * 2, 62, 1, 2 + (k % 2) * 2);
      }
    },
    ground: ['#5b5560', '#433e4a', '#6e6874', '#7a7480', '#9a94a2', '#3a3440'],
    hard: ['#4a4450', '#6e6878', '#241f2a'],
    brick: ['#8a3a30', '#3a1614', '#b85a48'],
    liquid: ['#ffe070', '#ff6a1a', '#c43a10'],
    lava: true,
    debris: ['#8a3a30', '#b85a48', '#3a1614'],
  },
};

const themes = new Map<ThemeId, Theme>();

/** A world's look, painted the first time it is needed. */
export function theme(id: ThemeId): Theme {
  let found = themes.get(id);
  if (!found) {
    found = buildTheme(id, LOOKS[id]);
    themes.set(id, found);
  }
  return found;
}

function buildTheme(id: ThemeId, look: Look): Theme {
  const [face, mortar, light] = look.brick;
  return {
    id,
    backdrop: look.backdrop,
    sky: ditherSky(look.sky),
    far: paint(STRIP_W, STRIP_H, look.far),
    near: paint(STRIP_W, STRIP_H, look.near),
    farSpeed: look.farSpeed,
    nearSpeed: look.nearSpeed,
    brick: paint(TILE, TILE, (ctx) => {
      rect(ctx, mortar, 0, 0, TILE, TILE);
      for (let row = 0; row < 4; row++) {
        const offset = row % 2 === 0 ? 0 : 4;
        for (let x = -offset; x < TILE; x += 8) {
          rect(ctx, face, x + 1, row * 4 + 1, 7, 3);
          rect(ctx, light, x + 1, row * 4 + 1, 6, 1);
        }
      }
    }),
    platform: platformSprite(id),
    surface: look.liquid ? surfaceFrames(look.liquid, look.lava) : [],
    lava: look.lava,
    debris: look.debris,
  };
}

function platformSprite(id: ThemeId): Sprite {
  const w = PLATFORM_WIDTH;
  const h = PLATFORM_HEIGHT;
  return paint(w, h, (ctx) => {
    if (id === 'sky') {
      for (let x = 4; x < w; x += 8) disc(ctx, x, 4, 4, '#d4e6fa');
      for (let x = 4; x < w; x += 8) disc(ctx, x, 3, 3.5, '#ffffff');
      return;
    }
    const [edge, face, top, bolt] =
      id === 'meadow'
        ? ['#4a2a12', '#a8703a', '#d4a064', '#c8c8d0']
        : id === 'cave'
          ? ['#2a2040', '#6a5a8a', '#9a8aba', '#6ef0ff']
          : ['#1a1820', '#5a5664', '#8a8694', '#e0a040'];
    rect(ctx, edge, 0, 0, w, h);
    rect(ctx, face, 1, 1, w - 2, h - 3);
    rect(ctx, top, 1, 1, w - 2, 1);
    for (let x = 8; x < w; x += 8) rect(ctx, edge, x, 1, 1, h - 3);
    rect(ctx, bolt, 2, 3, 2, 2);
    rect(ctx, bolt, w - 4, 3, 2, 2);
  });
}

/** Eight frames of a rippling water or lava surface tile. */
function surfaceFrames([shine, body, deep]: [string, string, string], lava: boolean): Sprite[] {
  return Array.from({ length: 8 }, (_, frame) =>
    paint(TILE, TILE, (ctx) => {
      for (let x = 0; x < TILE; x++) {
        const phase = ((x + frame * 2) / TILE) * Math.PI * 2;
        const top = 3 + Math.round(Math.sin(phase) * 1.4);
        rect(ctx, body, x, top, 1, TILE - top);
        rect(ctx, deep, x, 11, 1, TILE - 11);
        rect(ctx, shine, x, top, 1, 1);
        if (lava && Math.sin(phase * 2 + frame) > 0.6) rect(ctx, shine, x, top + 1, 1, 2);
        if (!lava && (x + frame) % 8 === 0) rect(ctx, shine, x, top + 4, 2, 1);
      }
    }),
  );
}

/** Tiles baked into the terrain: everything that never changes or moves. */
export const CHUNK_COLS = 16;

/** Paints the unchanging tiles of columns [col, col + CHUNK_COLS) into a canvas. */
export function paintChunk(world: World, themeId: ThemeId, first: number): Sprite {
  const look = LOOKS[themeId];
  return paint(CHUNK_COLS * TILE, world.height, (ctx) => {
    // Decorations can reach into the next chunk, so paint a column either side.
    for (let col = first - 1; col <= first + CHUNK_COLS; col++) {
      for (let row = 0; row < world.rows; row++) {
        const x = (col - first) * TILE;
        const y = row * TILE;
        const tile = world.at(col, row);
        if (col < 0 || col >= world.cols || isDynamic(tile) || tile === T.EMPTY) continue;
        if (tile === T.GROUND) ground(ctx, world, look, themeId, col, row, x, y);
        else if (tile === T.HARD) hardBlock(ctx, look, x, y);
        else if (tile === T.ONE_WAY) oneWay(ctx, themeId, x, y);
        else if (tile === T.SPIKES) spikes(ctx, x, y);
        else if (tile === T.LIQUID && look.liquid) liquid(ctx, world, look, col, row, x, y);
      }
    }
  });
}

function ground(
  ctx: Ctx,
  world: World,
  look: Look,
  id: ThemeId,
  col: number,
  row: number,
  x: number,
  y: number,
): void {
  const [body, dark, speck, top, topLight, topDark] = look.ground;
  const open = (dc: number, dr: number) => world.at(col + dc, row + dr) !== T.GROUND;
  const above = row > 0 && open(0, -1);
  const below = row < world.rows - 1 && open(0, 1);
  const left = open(-1, 0);
  const right = open(1, 0);

  if (id === 'castle') {
    rect(ctx, look.ground[1], x, y, TILE, TILE);
    for (let r = 0; r < 2; r++) {
      const offset = (row + r) % 2 === 0 ? 0 : 8;
      for (let bx = -offset; bx < TILE; bx += 16) {
        rect(ctx, body, x + Math.max(0, bx + 1), y + r * 8 + 1, Math.min(15, TILE - bx - 1), 6);
        rect(ctx, speck, x + Math.max(0, bx + 1), y + r * 8 + 1, Math.min(14, TILE - bx - 1), 1);
      }
    }
    if (above) rect(ctx, topLight, x, y, TILE, 1);
    return;
  }

  rect(ctx, body, x, y, TILE, TILE);
  if (id === 'sky') {
    rect(ctx, dark, x, y + 10, TILE, 6);
    if (below) {
      for (let dx = 0; dx < TILE; dx += 4) disc(ctx, x + dx + 2, y + 12, 3, dark);
    }
    if (above) {
      for (let dx = 0; dx < TILE; dx += 4) disc(ctx, x + dx + 2, y + 1, 2.5, top);
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const px = Math.floor(hash(col, row, i) * 15);
      const py = Math.floor(hash(col, row, i + 9) * 15);
      rect(ctx, i % 2 ? speck : dark, x + px, y + py, 2, 1);
    }
    if (below) rect(ctx, dark, x, y + TILE - 2, TILE, 2);
  }
  if (left && id !== 'sky') rect(ctx, dark, x, y, 1, TILE);
  if (right && id !== 'sky') rect(ctx, dark, x + TILE - 1, y, 1, TILE);

  if (above && id !== 'sky') {
    // A lip of grass or moss with blades hanging over.
    rect(ctx, top, x, y, TILE, 4);
    rect(ctx, topLight, x, y, TILE, 1);
    for (let dx = 0; dx < TILE; dx++) {
      const hang = Math.floor(hash(col * 16 + dx, row) * 3);
      rect(ctx, top, x + dx, y + 4, 1, hang);
      rect(ctx, topDark, x + dx, y + 4 + hang, 1, 1);
    }
    decorate(ctx, id, col, row, x, y);
  }
  if (below && id === 'cave') {
    // Stalactites drip from the ceiling.
    const length = Math.floor(hash(col, row, 3) * 10);
    if (length > 3) {
      for (let i = 0; i < length; i++) {
        const half = Math.max(0, Math.round(((length - i) / length) * 3));
        rect(ctx, dark, x + 8 - half, y + TILE + i, half * 2 + 1, 1);
      }
    }
  }
}

/** Flowers and tufts on the meadow, mushrooms and crystals in the cave. */
function decorate(ctx: Ctx, id: ThemeId, col: number, row: number, x: number, y: number): void {
  const roll = hash(col, row, 7);
  const dx = Math.floor(hash(col, row, 8) * 10) + 2;
  if (id === 'meadow') {
    if (roll < 0.25) {
      rect(ctx, '#3a8a30', x + dx, y - 4, 1, 4);
      rect(
        ctx,
        pickColor(roll, ['#ff5a7a', '#ffd23a', '#ffffff', '#8a7aff']),
        x + dx - 1,
        y - 6,
        3,
        2,
      );
      rect(ctx, '#ffe8a0', x + dx, y - 6, 1, 1);
    } else if (roll < 0.45) {
      for (let i = 0; i < 3; i++)
        rect(ctx, '#4ea83a', x + dx + i * 2 - 2, y - 2 - (i % 2) * 2, 1, 2 + (i % 2) * 2);
    } else if (roll < 0.55) {
      disc(ctx, x + dx, y - 5, 5, '#3a9a3a');
      disc(ctx, x + dx - 1, y - 6, 3, '#5ab84a');
      rect(ctx, '#62c048', x, y, TILE, 1);
    }
  } else if (id === 'cave') {
    if (roll < 0.2) {
      rect(ctx, '#e8d8c0', x + dx, y - 3, 1, 3);
      rect(ctx, '#e05a8a', x + dx - 2, y - 5, 5, 2);
      rect(ctx, '#ffffff', x + dx - 1, y - 5, 1, 1);
    } else if (roll < 0.35) {
      rect(ctx, '#3fb8d8', x + dx, y - 6, 2, 6);
      rect(ctx, '#3fb8d8', x + dx + 3, y - 4, 2, 4);
      rect(ctx, '#aef6ff', x + dx, y - 6, 1, 5);
    }
  }
}

function pickColor(roll: number, colors: string[]): string {
  return colors[Math.floor(roll * 97) % colors.length] ?? '#fff';
}

function hardBlock(ctx: Ctx, look: Look, x: number, y: number): void {
  const [face, light, dark] = look.hard;
  rect(ctx, dark, x, y, TILE, TILE);
  rect(ctx, light, x, y, TILE - 1, TILE - 1);
  rect(ctx, face, x + 1, y + 1, TILE - 2, TILE - 2);
  rect(ctx, dark, x + 3, y + 3, TILE - 6, 1);
  rect(ctx, dark, x + 3, y + 3, 1, TILE - 6);
  rect(ctx, light, x + 4, y + TILE - 4, TILE - 7, 1);
  rect(ctx, light, x + TILE - 4, y + 4, 1, TILE - 7);
}

function oneWay(ctx: Ctx, id: ThemeId, x: number, y: number): void {
  if (id === 'sky') {
    for (let dx = 2; dx < TILE; dx += 6) disc(ctx, x + dx, y + 4, 4, '#d4e6fa');
    for (let dx = 2; dx < TILE; dx += 6) disc(ctx, x + dx, y + 3, 3.5, '#ffffff');
    return;
  }
  const [edge, face, top] =
    id === 'meadow'
      ? ['#4a2a12', '#b07a3c', '#dca868']
      : id === 'cave'
        ? ['#2a2040', '#6b5a80', '#9a8ab0']
        : ['#1a1820', '#6a6470', '#9a94a2'];
  rect(ctx, edge, x, y, TILE, 6);
  rect(ctx, face, x, y + 1, TILE, 4);
  rect(ctx, top, x, y + 1, TILE, 1);
  rect(ctx, edge, x + 7, y + 1, 1, 4);
  if (id === 'meadow') {
    rect(ctx, edge, x + 3, y + 6, 2, 3);
    rect(ctx, edge, x + 11, y + 6, 2, 3);
  } else if (id === 'cave') {
    for (let dx = 0; dx < TILE; dx++) rect(ctx, edge, x + dx, y + 6, 1, (dx * 7) % 3);
  } else {
    rect(ctx, edge, x + 2, y + 6, 1, 4);
    rect(ctx, edge, x + 13, y + 6, 1, 4);
  }
}

function spikes(ctx: Ctx, x: number, y: number): void {
  for (let s = 0; s < 4; s++) {
    const sx = x + s * 4;
    for (let i = 0; i < 8; i++) {
      const half = Math.floor(i / 4);
      const color = i < 2 ? '#f0f0f8' : '#a0a4b4';
      rect(ctx, color, sx + 2 - half, y + 8 + i, half * 2 + (i < 4 ? 1 : 2), 1);
    }
    rect(ctx, '#5a5e70', sx + 3, y + 12, 1, 4);
  }
}

function liquid(
  ctx: Ctx,
  world: World,
  look: Look,
  col: number,
  row: number,
  x: number,
  y: number,
): void {
  const [, body, deep] = look.liquid ?? ['', '#000', '#000'];
  const surface = world.at(col, row - 1) !== T.LIQUID;
  if (surface) {
    // The surface itself ripples (drawn each frame); lava lights the air.
    if (look.lava) {
      const glow = ctx.createLinearGradient(0, y - 28, 0, y + 4);
      glow.addColorStop(0, 'rgb(255 120 40 / 0)');
      glow.addColorStop(1, 'rgb(255 120 40 / 0.3)');
      ctx.fillStyle = glow;
      ctx.fillRect(x, y - 28, TILE, 32);
    }
    return;
  }
  rect(ctx, body, x, y, TILE, TILE);
  rect(ctx, deep, x, y + 6, TILE, TILE - 6);
  if (hash(col, row) < 0.4) rect(ctx, body, x + Math.floor(hash(col, row, 1) * 12), y + 9, 3, 1);
}
