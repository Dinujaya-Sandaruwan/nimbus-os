/**
 * Cloud Hopper's pixel art: small palette bitmaps (one character per
 * pixel) and a few shapes computed pixel by pixel, painted once into
 * canvases at their true size. The game scales them up without smoothing.
 */
import type { EnemyKind } from './world';

export type Sprite = HTMLCanvasElement;

/** A sprite facing right and its mirror image. */
export interface Facing {
  right: Sprite;
  left: Sprite;
}

type Palette = Record<string, string>;

function canvas(width: number, height: number): [Sprite, CanvasRenderingContext2D | null] {
  const sprite = document.createElement('canvas');
  sprite.width = width;
  sprite.height = height;
  return [sprite, sprite.getContext('2d')];
}

/** Paints a bitmap onto `ctx` at (x, y); '.' and unknown characters are clear. */
function stamp(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: Palette,
  x = 0,
  y = 0,
): void {
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const color = palette[row.charAt(dx)];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x + dx, y + dy, 1, 1);
    }
  });
}

function bitmap(rows: readonly string[], palette: Palette): Sprite {
  const [sprite, ctx] = canvas(Math.max(...rows.map((row) => row.length)), rows.length);
  if (ctx) stamp(ctx, rows, palette);
  return sprite;
}

function mirror(sprite: Sprite): Sprite {
  const [flipped, ctx] = canvas(sprite.width, sprite.height);
  if (ctx) {
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, -sprite.width, 0);
  }
  return flipped;
}

function facing(sprite: Sprite): Facing {
  return { right: sprite, left: mirror(sprite) };
}

function compose(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const [sprite, ctx] = canvas(width, height);
  if (ctx) paint(ctx);
  return sprite;
}

// The hero: Puff, a little cloud in a red scarf.

const HERO = [
  '......oo..ooo...',
  '.....owwoowwwo..',
  '...oowwwwwwwwwo.',
  '..owwwwwwwwwwwwo',
  '.owwwwwwwwwwwwwo',
  '.owlwwwwwwewwewo',
  'owllwwwwwwewwewo',
  'owllwwwwwpwwwwpo',
  'owlllwwwwwwwwwwo',
  'orrrrrrrrrrrrrro',
  'odrrrrrrrrrrrrdo',
  '.osllllllllllso.',
  '..oosssssssooo..',
];

const HERO_PALETTE: Palette = {
  o: '#27325c',
  w: '#ffffff',
  l: '#dde6fa',
  s: '#aebce4',
  e: '#1b1f3b',
  p: '#ff9db5',
  r: '#e84a4a',
  d: '#a8323a',
  f: '#3d2f63',
  F: '#6d5c9e',
};

const FOOT = ['ff.', 'fFf'];

export type HeroPose =
  'idle' | 'blink' | 'run0' | 'run1' | 'run2' | 'run3' | 'jump' | 'fall' | 'skid' | 'hurt';

/** Back foot x, y; front foot x, y; how far down the body sits. */
const POSES: Record<HeroPose, [number, number, number, number, number]> = {
  idle: [4, 14, 9, 14, 1],
  blink: [4, 14, 9, 14, 1],
  run0: [2, 13, 10, 14, 0],
  run1: [5, 14, 8, 14, 1],
  run2: [3, 14, 10, 13, 0],
  run3: [4, 14, 8, 14, 1],
  jump: [4, 13, 9, 13, 0],
  fall: [2, 13, 10, 13, 0],
  skid: [5, 14, 11, 14, 1],
  hurt: [3, 14, 10, 14, 1],
};

function hero(pose: HeroPose): Sprite {
  const [backX, backY, frontX, frontY, bodyY] = POSES[pose];
  return compose(16, 16, (ctx) => {
    stamp(ctx, FOOT, HERO_PALETTE, backX, backY);
    stamp(ctx, FOOT, HERO_PALETTE, frontX, frontY);
    stamp(ctx, HERO, HERO_PALETTE, 0, bodyY);
    const dot = (x: number, y: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y + bodyY, 1, 1);
    };
    if (pose === 'blink') {
      for (const x of [10, 13]) {
        dot(x, 5, HERO_PALETTE.w ?? '#fff');
        dot(x, 6, HERO_PALETTE.o ?? '#000');
      }
    } else if (pose === 'hurt') {
      for (const x of [10, 13]) {
        dot(x, 5, '#fff');
        dot(x, 6, '#fff');
      }
      for (const [x, y] of [
        [9, 4],
        [10, 5],
        [9, 6],
        [14, 4],
        [13, 5],
        [14, 6],
      ] as const) {
        dot(x, y, HERO_PALETTE.e ?? '#000');
      }
    }
  });
}

// Enemies, facing right.

const WALKER_BODY = [
  '................',
  '................',
  '................',
  '.....oooooo.....',
  '...oogggGggoo...',
  '..ogggGGgggggo..',
  '.ogggGggggggggo.',
  '.oggggggggggggo.',
  'oggyggggggggyggo',
  'oooooooooooooooo',
  '.obbwebbbbwebbo.',
  '.obbwebbbbwebbo.',
  '..obbbbmmbbbbo..',
  '...oooooooooo...',
];
const WALKER_LEGS = [
  ['...oo...oo..oo..', '..oo...oo..oo...'],
  ['....oo..oo..oo..', '.....oo..oo..oo.'],
];
const WALKER_FLAT = [
  '..oooooooooooo..',
  '.ogggGgggggyggo.',
  'oooooooooooooooo',
  '.obbxbbbbbbxbbo.',
];
const WALKER_PALETTE: Palette = {
  o: '#2a1d12',
  g: '#5d9b3a',
  G: '#9bd66a',
  y: '#e8d25a',
  b: '#ecc68e',
  w: '#ffffff',
  e: '#1a1a1a',
  x: '#1a1a1a',
  m: '#8a3030',
};

const HOPPER_SIT = [
  '.....oooooo.....',
  '...oojjjjjjoo...',
  '..ojjJJjjjjjjjo.',
  '.ojjJjjwejjwejjo',
  '.ojjjjjwejjwejjo',
  'ojjjjjjjjjjjjjjo',
  'ojjjjjjmmmjjjjjo',
  '.ojjjjjjjjjjjjo.',
  '..oooooooooooo..',
];
const HOPPER_LEAP = [
  '......oooo......',
  '.....ojjjjo.....',
  '....ojJjjjjo....',
  '....ojJjjjjo....',
  '...ojjwejwejo...',
  '...ojjwejwejo...',
  '...ojjjjjjjjo...',
  '...ojjjmmjjjo...',
  '...ojjjjjjjjo...',
  '....ojjjjjjo....',
  '....ojjjjjjo....',
  '...oo.o..o.oo...',
];
const HOPPER_PALETTE: Palette = {
  o: '#123a52',
  j: '#4cc2e8',
  J: '#b4f2ff',
  w: '#ffffff',
  e: '#10202c',
  m: '#1d4a6a',
};

const SPIKY_BODY = [
  '................',
  '................',
  '...S...S...S....',
  '...So.oSo.oSo...',
  '.S.okkkkkkkkko..',
  '.Sokkkkkkkkkkko.',
  'Sokkkkkkkkkwekko',
  '.okkkkkkkkkwekko',
  'Sokkkkkkkkkkkkno',
  '.okkkkkkkkkkkko.',
  'Sokkkkkkkkkkkbo.',
  '.okkkkkkkkkkbo..',
  '..okkkkkkkkko...',
  '...ooooooooo....',
];
const SPIKY_LEGS = [
  ['....oo...oo.....', '...oo...oo......'],
  ['.....oo.oo......', '....oo.oo.......'],
];
const SPIKY_PALETTE: Palette = {
  o: '#2a1630',
  k: '#8a4ea0',
  S: '#f4ead2',
  w: '#ffffff',
  e: '#1a0f1f',
  n: '#ff7aa8',
  b: '#d9b3e0',
};

const FLYER_BODY = [
  '..oooooooo..',
  '.oynynyyweo.',
  'oynynynyyweo',
  'oynynynyyyyo',
  'oynynynyyymo',
  '.oynynyyyyo.',
  '..oooooooo..',
];
const WINGS_UP = [
  '.WW...WW..',
  'WvvW.WvvW.',
  'WvvvWWvvvW',
  '.WvvvWvvvW',
  '..WvvWvvW.',
  '...WWWWW..',
];
const WINGS_DOWN = [...WINGS_UP].reverse();
const FLYER_PALETTE: Palette = {
  o: '#2a220a',
  y: '#ffcf3a',
  n: '#3a2a10',
  w: '#ffffff',
  e: '#1a1a1a',
  m: '#8a3a10',
  W: '#9fc7e8',
  v: 'rgb(235 247 255 / 0.85)',
};

function enemies(): Record<EnemyKind, Facing[]> & { flat: Facing } {
  const legs = (body: string[], legRows: string[], palette: Palette) =>
    facing(
      compose(16, 16, (ctx) => {
        stamp(ctx, body, palette);
        stamp(ctx, legRows, palette, 0, 14);
      }),
    );
  return {
    walker: WALKER_LEGS.map((rows) => legs(WALKER_BODY, rows, WALKER_PALETTE)),
    flat: facing(compose(16, 16, (ctx) => stamp(ctx, WALKER_FLAT, WALKER_PALETTE, 0, 12))),
    hopper: [
      facing(compose(16, 16, (ctx) => stamp(ctx, HOPPER_SIT, HOPPER_PALETTE, 0, 7))),
      facing(compose(16, 16, (ctx) => stamp(ctx, HOPPER_LEAP, HOPPER_PALETTE, 0, 2))),
    ],
    spiky: SPIKY_LEGS.map((rows) => legs(SPIKY_BODY, rows, SPIKY_PALETTE)),
    flyer: [WINGS_UP, WINGS_DOWN].map((wings, i) =>
      facing(
        compose(16, 16, (ctx) => {
          if (i === 1) stamp(ctx, wings, FLYER_PALETTE, 3, 9);
          stamp(ctx, FLYER_BODY, FLYER_PALETTE, 2, 6);
          if (i === 0) stamp(ctx, wings, FLYER_PALETTE, 3, 0);
        }),
      ),
    ),
  };
}

// Pickups.

const GEM = [
  '...oooo...',
  '..oWLLco..',
  '.oWLLLLcco',
  'oooooooooo',
  '.oLLLccco.',
  '..oLccco..',
  '...oLco...',
  '....oo....',
];
const GEM_PALETTE: Palette = { o: '#4a148c', W: '#ffffff', L: '#f3c6ff', c: '#b44fd0' };

const HEART = [
  '.oo...oo.',
  'oRRo.oRRo',
  'oRWRoRRRo',
  'oRRRRRRRo',
  '.oRRRRRo.',
  '..oRRRo..',
  '...oRo...',
  '....o....',
];

/**
 * A coin turned `turn` of the way to edge-on (0 flat, 1 edge), 8 × 12:
 * a gold disc with a rim, lit from the left, with a mark down its middle.
 */
function coin(turn: number): Sprite {
  const rx = 4 - turn * 3;
  return compose(8, 12, (ctx) => {
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 8; x++) {
        const nx = (x + 0.5 - 4) / rx;
        const ny = (y + 0.5 - 6) / 6;
        const d = nx * nx + ny * ny;
        if (d > 1) continue;
        let color = '#ffc93c';
        if (d > 0.62 || rx < 1.5) color = nx < -0.2 ? '#ffe27a' : '#c98a10';
        if (d > 0.62 && (y === 0 || y === 11 || Math.abs(nx) > 0.8)) color = '#8a5a00';
        if (d <= 0.62 && nx < -0.35) color = '#fff1b0';
        if (d <= 0.62 && Math.abs(x + 0.5 - 4) < 0.6 && y > 2 && y < 9) color = '#e0a020';
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

const QUESTION = ['.oooo.', 'oo..oo', '....oo', '...oo.', '..oo..', '..oo..', '......', '..oo..'];

/** A beveled 16 × 16 block: face, light top-left edge, dark bottom-right. */
function block(face: string, light: string, dark: string, rivet: string): Sprite {
  return compose(16, 16, (ctx) => {
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 15, 15);
    ctx.fillStyle = face;
    ctx.fillRect(1, 1, 14, 14);
    ctx.fillStyle = rivet;
    for (const [x, y] of [
      [2, 2],
      [13, 2],
      [2, 13],
      [13, 13],
    ] as const) {
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(15, 0, 1, 16);
  });
}

function questionBlock(face: string, light: string): Sprite {
  const base = block(face, light, '#a86a08', '#8a5a00');
  return compose(16, 16, (ctx) => {
    ctx.drawImage(base, 0, 0);
    stamp(ctx, QUESTION, { o: '#8a5a00' }, 6, 5);
    stamp(ctx, QUESTION, { o: '#fff8dc' }, 5, 4);
  });
}

/** A spring: squashed or at rest. */
function spring(squashed: boolean): Sprite {
  return compose(16, 16, (ctx) => {
    const top = squashed ? 9 : 3;
    // Coil.
    ctx.fillStyle = '#5a6272';
    for (let y = top + 3; y < 13; y += 2) ctx.fillRect(4, y, 8, 1);
    ctx.fillStyle = '#c8d0dc';
    for (let y = top + 3; y < 13; y += 2) ctx.fillRect(5, y, 6, 1);
    ctx.fillStyle = '#8a92a2';
    for (let y = top + 4; y < 13; y += 2) ctx.fillRect(4, y, 8, 1);
    // Base and cap.
    ctx.fillStyle = '#3a1a20';
    ctx.fillRect(1, 13, 14, 3);
    ctx.fillStyle = '#b8323a';
    ctx.fillRect(2, 13, 12, 2);
    ctx.fillStyle = '#3a1a20';
    ctx.fillRect(0, top, 16, 3);
    ctx.fillStyle = '#e84a4a';
    ctx.fillRect(1, top, 14, 2);
    ctx.fillStyle = '#ff9a8a';
    ctx.fillRect(2, top, 10, 1);
  });
}

export interface Sprites {
  hero: Record<HeroPose, Facing>;
  enemies: ReturnType<typeof enemies>;
  coins: Sprite[];
  gem: Sprite;
  heart: Sprite;
  heartEmpty: Sprite;
  question: Sprite[];
  used: Sprite;
  spring: [Sprite, Sprite];
}

let cache: Sprites | null = null;

/** The sprites, painted the first time they are needed. */
export function sprites(): Sprites {
  cache ??= build();
  return cache;
}

function build(): Sprites {
  const poses = Object.keys(POSES) as HeroPose[];
  const heroes = Object.fromEntries(poses.map((pose) => [pose, facing(hero(pose))]));
  return {
    hero: heroes as Record<HeroPose, Facing>,
    enemies: enemies(),
    coins: [coin(0), coin(0.45), coin(1), coin(0.45)],
    gem: bitmap(GEM, GEM_PALETTE),
    heart: bitmap(HEART, { o: '#3a0a14', R: '#f0304a', W: '#ffd0d8' }),
    heartEmpty: bitmap(HEART, { o: '#3a0a14', R: '#4a3a44', W: '#5a4a54' }),
    question: [
      questionBlock('#f0ae22', '#ffd970'),
      questionBlock('#f5bb38', '#ffe38a'),
      questionBlock('#fac850', '#fff0b0'),
      questionBlock('#f5bb38', '#ffe38a'),
    ],
    used: block('#9a6a3a', '#b8885a', '#5a3a1a', '#5a3a1a'),
    spring: [spring(false), spring(true)],
  };
}
