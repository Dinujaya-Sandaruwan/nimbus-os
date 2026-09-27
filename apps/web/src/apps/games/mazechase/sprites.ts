/**
 * The cast and the props, painted once into layers and copied each frame:
 * the Muncher's glossy ball, the chasers' bodies (two skirt frames each,
 * plus frightened ones), the power pellet and the bonus fruit. Only the
 * parts that move, like the Muncher's mouth and the chasers' eyes, are
 * drawn fresh.
 */
import { Layer } from '../engine';
import type { ChaserKind } from './levels';

/** The Muncher's radius, and the size of the square each sprite sits in. */
export const HERO_R = 11.5;
const HERO_BOX = 36;
const CHASER_BOX = 40;
const FRUIT_BOX = 22;
const POWER_BOX = 26;

type Dir = 0 | 1 | 2 | 3;

const heroBall = new Layer(HERO_BOX, HERO_BOX, (ctx) => {
  const c = HERO_BOX / 2;
  ctx.save();
  ctx.shadowColor = 'rgb(255 205 40 / 0.9)';
  ctx.shadowBlur = 9;
  ctx.fillStyle = '#f5b400';
  ctx.beginPath();
  ctx.arc(c, c, HERO_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const skin = ctx.createRadialGradient(c - 4, c - 5, 1, c, c, HERO_R + 1);
  skin.addColorStop(0, '#fffbe2');
  skin.addColorStop(0.3, '#ffe34d');
  skin.addColorStop(0.78, '#f6b300');
  skin.addColorStop(1, '#b97400');
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(c, c, HERO_R, 0, Math.PI * 2);
  ctx.fill();

  // Light bouncing up from the floor along the bottom edge.
  ctx.strokeStyle = 'rgb(255 240 190 / 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(c, c, HERO_R - 1.5, Math.PI * 0.2, Math.PI * 0.8);
  ctx.stroke();
});

/** Turns the drawing to face `dir`; left is mirrored so the eye stays on top. */
function face(ctx: CanvasRenderingContext2D, dir: Dir): void {
  if (dir === 2) ctx.scale(-1, 1);
  else if (dir === 1) ctx.rotate(Math.PI / 2);
  else if (dir === 3) ctx.rotate(-Math.PI / 2);
}

/**
 * The Muncher facing `dir` with its mouth open by `half` radians either
 * side (π swallows it whole: the end of its death).
 */
export function drawHero(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: Dir,
  half: number,
): void {
  if (half >= Math.PI) return;
  ctx.save();
  ctx.translate(x, y);
  face(ctx, dir);
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.arc(0, 0, HERO_BOX, half, Math.PI * 2 - half);
  ctx.closePath();
  ctx.clip();
  heroBall.draw(ctx, -HERO_BOX / 2, -HERO_BOX / 2);

  // The inside of the mouth is shaded, so it reads as an opening.
  if (half > 0.05) {
    ctx.strokeStyle = 'rgb(120 60 0 / 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(half) * HERO_R, Math.sin(half) * HERO_R);
    ctx.lineTo(-1, 0);
    ctx.lineTo(Math.cos(half) * HERO_R, -Math.sin(half) * HERO_R);
    ctx.stroke();
  }

  if (half < 2.2) {
    ctx.fillStyle = '#2b1700';
    ctx.beginPath();
    ctx.ellipse(1.5, -6, 1.7, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(1.6, -7.4, 0.9, 0.9);
  }
  ctx.restore();
}

/** The chasers' skirt: a wave along the bottom, shifted on alternate frames. */
function bodyPath(cx: number, cy: number, frame: number): Path2D {
  const path = new Path2D();
  const w = 12;
  path.moveTo(cx - w, cy + 8);
  path.lineTo(cx - w, cy - 1);
  path.arc(cx, cy - 1, w, Math.PI, 0);
  path.lineTo(cx + w, cy + 8);
  for (let k = 1; k <= 24; k++) {
    const x = cx + w - k;
    const y = cy + 9.5 + 2.6 * Math.sin((k / 24) * Math.PI * 6 + frame * Math.PI);
    path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

function paintBody(
  ctx: CanvasRenderingContext2D,
  fill: string,
  shade: string,
  frame: number,
): { path: Path2D; c: number } {
  const c = CHASER_BOX / 2;
  const path = bodyPath(c, c, frame);
  ctx.save();
  ctx.shadowColor = fill;
  ctx.shadowBlur = 9;
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.restore();

  ctx.save();
  ctx.clip(path);
  const light = ctx.createRadialGradient(c - 5, c - 8, 1, c - 2, c - 4, 16);
  light.addColorStop(0, 'rgb(255 255 255 / 0.6)');
  light.addColorStop(0.45, 'rgb(255 255 255 / 0.08)');
  light.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, CHASER_BOX, CHASER_BOX);
  const dark = ctx.createLinearGradient(0, c - 4, 0, c + 12);
  dark.addColorStop(0, 'rgb(0 0 0 / 0)');
  dark.addColorStop(1, shade);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, CHASER_BOX, CHASER_BOX);
  ctx.restore();

  ctx.strokeStyle = shade;
  ctx.lineWidth = 1;
  ctx.stroke(path);
  return { path, c };
}

/** Each chaser's own crest on top of its head. */
function paintCrest(ctx: CanvasRenderingContext2D, kind: ChaserKind): void {
  const c = CHASER_BOX / 2;
  const top = c - 13;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (kind.personality) {
    case 'hunter': {
      // A flickering tuft of flame.
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.moveTo(c - 4, top + 3);
      ctx.quadraticCurveTo(c - 3, top - 3, c + 1, top - 6);
      ctx.quadraticCurveTo(c, top - 1, c + 4, top - 3);
      ctx.quadraticCurveTo(c + 5, top + 1, c + 3, top + 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff2b0';
      ctx.beginPath();
      ctx.ellipse(c + 0.5, top + 0.5, 1.4, 2.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ambusher': {
      // Two little horns.
      ctx.fillStyle = kind.shade;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(c + side * 3, top + 3);
        ctx.quadraticCurveTo(c + side * 7, top - 1, c + side * 8, top - 5);
        ctx.quadraticCurveTo(c + side * 8, top + 1, c + side * 7, top + 4.5);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'trickster': {
      // A sprouting leaf.
      ctx.strokeStyle = '#0f7a57';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(c, top + 2);
      ctx.quadraticCurveTo(c + 1, top - 2, c - 1, top - 4);
      ctx.stroke();
      ctx.fillStyle = '#a5ff6b';
      ctx.beginPath();
      ctx.ellipse(c + 3, top - 4, 3.6, 1.8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6fd83a';
      ctx.beginPath();
      ctx.ellipse(c - 3.5, top - 3, 3, 1.5, 0.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'wanderer': {
      // A bobbing antenna.
      ctx.strokeStyle = kind.shade;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(c + 1, top + 2);
      ctx.quadraticCurveTo(c + 3, top - 2, c + 5, top - 4);
      ctx.stroke();
      ctx.fillStyle = '#fff1c2';
      ctx.beginPath();
      ctx.arc(c + 5.5, top - 4.5, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

/** A frightened face: small worried eyes and a wobbly mouth. */
function paintScaredFace(ctx: CanvasRenderingContext2D, color: string): void {
  const c = CHASER_BOX / 2;
  ctx.fillStyle = color;
  ctx.fillRect(c - 5.5, c - 5, 3, 3);
  ctx.fillRect(c + 2.5, c - 5, 3, 3);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(c - 7, c + 4);
  for (let i = 1; i <= 7; i++) ctx.lineTo(c - 7 + i * 2, c + (i % 2 === 0 ? 4 : 2));
  ctx.stroke();
}

export interface ChaserSprites {
  body: [Layer, Layer];
}

export function chaserSprites(kind: ChaserKind): ChaserSprites {
  const frame = (n: number) =>
    new Layer(CHASER_BOX, CHASER_BOX, (ctx) => {
      paintCrest(ctx, kind);
      paintBody(ctx, kind.color, kind.shade, n);
    });
  return { body: [frame(0), frame(1)] };
}

const scared = (fill: string, shade: string, face: string, n: number) =>
  new Layer(CHASER_BOX, CHASER_BOX, (ctx) => {
    paintBody(ctx, fill, shade, n);
    paintScaredFace(ctx, face);
  });

/** Frightened bodies, blue and (when it is about to wear off) white. */
export const SCARED: [Layer, Layer] = [
  scared('#2a3cff', '#0a1478', '#ffd2b8', 0),
  scared('#2a3cff', '#0a1478', '#ffd2b8', 1),
];
export const SCARED_FLASH: [Layer, Layer] = [
  scared('#eef0ff', '#8a8fb8', '#ff3050', 0),
  scared('#eef0ff', '#8a8fb8', '#ff3050', 1),
];

export function drawChaserBody(ctx: CanvasRenderingContext2D, layer: Layer, x: number, y: number) {
  layer.draw(ctx, x - CHASER_BOX / 2, y - CHASER_BOX / 2);
}

const DX = [1, 0, -1, 0] as const;
const DY = [0, 1, 0, -1] as const;

/** A chaser's eyes, looking the way it is going (all that is left when eaten). */
export function drawEyes(ctx: CanvasRenderingContext2D, x: number, y: number, dir: Dir): void {
  const lx = DX[dir] * 1.6;
  const ly = DY[dir] * 1.6;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(x - 4.5 + lx * 0.6, y - 3 + ly * 0.6, 3.4, 4.2, 0, 0, Math.PI * 2);
  ctx.moveTo(x + 7.9 + lx * 0.6, y - 3 + ly * 0.6);
  ctx.ellipse(x + 4.5 + lx * 0.6, y - 3 + ly * 0.6, 3.4, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b2a8a';
  ctx.beginPath();
  ctx.arc(x - 4.5 + lx * 1.4, y - 3 + ly * 1.6, 2, 0, Math.PI * 2);
  ctx.moveTo(x + 6.5 + lx * 1.4, y - 3 + ly * 1.6);
  ctx.arc(x + 4.5 + lx * 1.4, y - 3 + ly * 1.6, 2, 0, Math.PI * 2);
  ctx.fill();
}

export const powerPellet = new Layer(POWER_BOX, POWER_BOX, (ctx) => {
  const c = POWER_BOX / 2;
  const glow = ctx.createRadialGradient(c, c, 2, c, c, c);
  glow.addColorStop(0, 'rgb(255 214 170 / 0.75)');
  glow.addColorStop(0.45, 'rgb(255 170 110 / 0.25)');
  glow.addColorStop(1, 'rgb(255 150 90 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, POWER_BOX, POWER_BOX);
  const ball = ctx.createRadialGradient(c - 1.5, c - 1.5, 0.5, c, c, 5.5);
  ball.addColorStop(0, '#ffffff');
  ball.addColorStop(0.5, '#ffe2c4');
  ball.addColorStop(1, '#ff9d5c');
  ctx.fillStyle = ball;
  ctx.beginPath();
  ctx.arc(c, c, 5.5, 0, Math.PI * 2);
  ctx.fill();
});

export function drawPowerPellet(ctx: CanvasRenderingContext2D, x: number, y: number) {
  powerPellet.draw(ctx, x - POWER_BOX / 2, y - POWER_BOX / 2);
}

type Paint = (ctx: CanvasRenderingContext2D, c: number) => void;

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stops: string[]) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, angle: number) {
  ctx.fillStyle = '#4caf50';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx * 0.45, angle, 0, Math.PI * 2);
  ctx.fill();
}

/** The bonus items, in the order FRUITS lists them. */
const FRUIT_PAINT: Paint[] = [
  // Grapes
  (ctx, c) => {
    ctx.strokeStyle = '#6d4c2f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c, c - 7);
    ctx.lineTo(c + 1, c - 10);
    ctx.stroke();
    leaf(ctx, c + 4, c - 8, 3.5, -0.4);
    const grape = ['#e2b8ff', '#9b4dd8', '#4a1580'];
    for (const [x, y] of [
      [-4, -4],
      [0, -5],
      [4, -4],
      [-2, 0],
      [2, 0],
      [0, 4],
    ] as const) {
      blob(ctx, c + x, c + y, 3.2, grape);
    }
  },
  // Lemon
  (ctx, c) => {
    const g = ctx.createRadialGradient(c - 3, c - 3, 1, c, c, 9);
    g.addColorStop(0, '#fffbd0');
    g.addColorStop(0.5, '#ffe03a');
    g.addColorStop(1, '#c79a00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c - 9, c + 1);
    ctx.quadraticCurveTo(c - 7, c - 7, c, c - 7);
    ctx.quadraticCurveTo(c + 7, c - 7, c + 9, c - 1);
    ctx.quadraticCurveTo(c + 7, c + 7, c, c + 7);
    ctx.quadraticCurveTo(c - 7, c + 7, c - 9, c + 1);
    ctx.fill();
    leaf(ctx, c + 6, c - 7, 3, -0.6);
  },
  // Watermelon slice
  (ctx, c) => {
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath();
    ctx.arc(c, c - 3, 10, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#c8f5a0';
    ctx.beginPath();
    ctx.arc(c, c - 3, 8.5, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#ff3b4e';
    ctx.beginPath();
    ctx.arc(c, c - 3, 7.5, 0, Math.PI);
    ctx.fill();
    ctx.fillStyle = '#2a1a12';
    for (const [x, y] of [
      [-4, 0],
      [0, 2],
      [4, 0],
      [-1.5, -1.5],
      [2, -1.5],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(c + x, c - 1 + y, 0.8, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  // Peach
  (ctx, c) => {
    blob(ctx, c, c + 1, 8.5, ['#fff0d8', '#ffab76', '#e8555a']);
    ctx.strokeStyle = 'rgb(160 40 40 / 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(c, c - 7);
    ctx.quadraticCurveTo(c - 3, c, c, c + 8);
    ctx.stroke();
    leaf(ctx, c + 4, c - 8, 3.8, -0.5);
  },
  // Pear
  (ctx, c) => {
    const g = ctx.createRadialGradient(c - 3, c, 1, c, c + 2, 10);
    g.addColorStop(0, '#f6ffc8');
    g.addColorStop(0.5, '#c5e04a');
    g.addColorStop(1, '#6f8f10');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c, c - 8);
    ctx.bezierCurveTo(c + 4, c - 8, c + 3, c - 2, c + 7, c + 3);
    ctx.bezierCurveTo(c + 9, c + 10, c - 9, c + 10, c - 7, c + 3);
    ctx.bezierCurveTo(c - 3, c - 2, c - 4, c - 8, c, c - 8);
    ctx.fill();
    ctx.strokeStyle = '#6d4c2f';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(c, c - 8);
    ctx.lineTo(c + 1, c - 10.5);
    ctx.stroke();
  },
  // Pineapple
  (ctx, c) => {
    ctx.fillStyle = '#3f9e3a';
    for (const angle of [-0.5, 0, 0.5]) {
      ctx.beginPath();
      ctx.ellipse(c + angle * 5, c - 7, 1.6, 4.5, angle, 0, Math.PI * 2);
      ctx.fill();
    }
    const g = ctx.createRadialGradient(c - 2, c, 1, c, c + 2, 8);
    g.addColorStop(0, '#ffe78a');
    g.addColorStop(1, '#c47a10');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(c, c + 3, 6, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgb(120 60 0 / 0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(c - 6, c + 3 + i * 3 - 3);
      ctx.lineTo(c + 6, c + 3 + i * 3 + 3);
      ctx.moveTo(c + 6, c + 3 + i * 3 - 3);
      ctx.lineTo(c - 6, c + 3 + i * 3 + 3);
    }
    ctx.stroke();
  },
  // Comet
  (ctx, c) => {
    const tail = ctx.createLinearGradient(c - 10, c + 8, c + 2, c - 2);
    tail.addColorStop(0, 'rgb(120 200 255 / 0)');
    tail.addColorStop(1, 'rgb(160 220 255 / 0.9)');
    ctx.strokeStyle = tail;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c - 9, c + 8);
    ctx.lineTo(c + 1, c - 1);
    ctx.stroke();
    ctx.fillStyle = '#fff6b0';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 7 : 3;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      ctx.lineTo(c + 3 + Math.cos(a) * r, c - 3 + Math.sin(a) * r);
    }
    ctx.fill();
  },
  // Crystal
  (ctx, c) => {
    const g = ctx.createLinearGradient(c - 8, c - 8, c + 8, c + 8);
    g.addColorStop(0, '#e0fbff');
    g.addColorStop(0.5, '#4fd8ff');
    g.addColorStop(1, '#1560c0');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(c - 8, c - 3);
    ctx.lineTo(c - 4, c - 8);
    ctx.lineTo(c + 4, c - 8);
    ctx.lineTo(c + 8, c - 3);
    ctx.lineTo(c, c + 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgb(255 255 255 / 0.7)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(c - 8, c - 3);
    ctx.lineTo(c + 8, c - 3);
    ctx.moveTo(c - 4, c - 8);
    ctx.lineTo(c - 2, c - 3);
    ctx.lineTo(c, c + 9);
    ctx.lineTo(c + 2, c - 3);
    ctx.lineTo(c + 4, c - 8);
    ctx.stroke();
  },
];

const fruitLayers = FRUIT_PAINT.map(
  (paint) =>
    new Layer(FRUIT_BOX, FRUIT_BOX, (ctx) => {
      // A soft drop shadow under each item.
      ctx.fillStyle = 'rgb(0 0 0 / 0.3)';
      ctx.beginPath();
      ctx.ellipse(FRUIT_BOX / 2 + 1, FRUIT_BOX / 2 + 8, 7, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      paint(ctx, FRUIT_BOX / 2);
    }),
);

export function drawFruit(ctx: CanvasRenderingContext2D, kind: number, x: number, y: number) {
  fruitLayers[kind]?.draw(ctx, x - FRUIT_BOX / 2, y - FRUIT_BOX / 2);
}
