/**
 * Brick Breaker's pictures: the starfield and its steel frame, glazed and
 * bevelled bricks, the chrome paddle, the ball and the falling capsules.
 * The static ones are painted into layers by the model; the moving ones
 * are drawn every frame, cheaply.
 */
import { BRICK_H, BRICK_W, HEIGHT, WALL, WIDTH, type Brick } from './levels';
import { POWERS, type PowerType } from './powers';

export const PADDLE_H = 14;
export const BALL_R = 6.5;
/** Size of the ball's sprite, and of the glow round it. */
export const BALL_SPRITE = 16;
export const GLOW_SPRITE = 52;

export interface Theme {
  top: string;
  bottom: string;
  nebula: [string, string, string];
  /** The planet hanging in the corner. */
  planet: [string, string];
  /** The frame's neon edge. */
  edge: string;
}

export const THEMES: Theme[] = [
  {
    top: '#050818',
    bottom: '#191040',
    nebula: ['rgb(110 70 230 / 0.34)', 'rgb(40 150 220 / 0.26)', 'rgb(230 80 180 / 0.16)'],
    planet: ['#5d7bd6', '#141c3e'],
    edge: 'rgb(120 210 255 / 0.75)',
  },
  {
    top: '#10040f',
    bottom: '#3a0d2c',
    nebula: ['rgb(230 60 120 / 0.3)', 'rgb(255 150 60 / 0.2)', 'rgb(120 60 220 / 0.2)'],
    planet: ['#e0874a', '#3a1208'],
    edge: 'rgb(255 150 190 / 0.75)',
  },
  {
    top: '#02110f',
    bottom: '#0a2d38',
    nebula: ['rgb(40 210 170 / 0.26)', 'rgb(80 120 255 / 0.22)', 'rgb(200 240 120 / 0.12)'],
    planet: ['#4fc0a4', '#082a26'],
    edge: 'rgb(120 255 210 / 0.75)',
  },
  {
    top: '#0b0906',
    bottom: '#2a1a08',
    nebula: ['rgb(255 170 60 / 0.24)', 'rgb(210 80 40 / 0.2)', 'rgb(255 230 150 / 0.1)'],
    planet: ['#d9b36a', '#2e1d06'],
    edge: 'rgb(255 210 120 / 0.75)',
  },
];

/** A repeatable random sequence, so a picture looks the same each time. */
function seeded(seed: number): () => number {
  let state = (seed * 16807 + 11) % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Deep space with nebulae, stars and a planet, in a riveted steel frame. */
export function paintBackground(ctx: CanvasRenderingContext2D, theme: Theme, seed: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, theme.top);
  sky.addColorStop(1, theme.bottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const random = seeded(seed);
  for (let i = 0; i < 7; i++) {
    const x = random() * WIDTH;
    const y = random() * HEIGHT * 0.8;
    const r = 90 + random() * 180;
    const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
    cloud.addColorStop(0, theme.nebula[i % 3] ?? theme.nebula[0]);
    cloud.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = cloud;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  for (let i = 0; i < 260; i++) {
    const x = random() * WIDTH;
    const y = random() * HEIGHT;
    const size = random() < 0.9 ? 0.5 + random() * 0.9 : 1.4 + random() * 0.8;
    const warm = random();
    ctx.globalAlpha = 0.35 + random() * 0.65;
    ctx.fillStyle = warm < 0.15 ? '#ffd9a8' : warm < 0.3 ? '#a8d0ff' : '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    // The brightest have a little cross of light.
    if (size > 1.8) {
      ctx.globalAlpha *= 0.5;
      ctx.fillRect(x - size * 3, y - 0.4, size * 6, 0.8);
      ctx.fillRect(x - 0.4, y - size * 3, 0.8, size * 6);
    }
  }
  ctx.globalAlpha = 1;

  // A planet low in one corner, lit from the upper left.
  const px = random() < 0.5 ? WIDTH * 0.86 : WIDTH * 0.14;
  const py = HEIGHT * 0.94;
  const pr = 150;
  const air = ctx.createRadialGradient(px, py, pr * 0.95, px, py, pr * 1.18);
  air.addColorStop(0, 'rgb(170 210 255 / 0.28)');
  air.addColorStop(1, 'rgb(170 210 255 / 0)');
  ctx.fillStyle = air;
  ctx.fillRect(px - pr * 1.2, py - pr * 1.2, pr * 2.4, pr * 2.4);
  const body = ctx.createRadialGradient(px - pr * 0.45, py - pr * 0.5, pr * 0.1, px, py, pr);
  body.addColorStop(0, theme.planet[0]);
  body.addColorStop(1, theme.planet[1]);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();
  // Cloud bands across it.
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(px, py - pr + 30 + i * 42, pr * 1.2, 5 + random() * 8, -0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Darker towards the edges, where the frame is.
  const vignette = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT / 2,
    HEIGHT * 0.3,
    WIDTH / 2,
    HEIGHT / 2,
    HEIGHT * 0.85,
  );
  vignette.addColorStop(0, 'rgb(0 0 0 / 0)');
  vignette.addColorStop(1, 'rgb(0 0 0 / 0.45)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  paintFrame(ctx, theme);
}

function paintFrame(ctx: CanvasRenderingContext2D, theme: Theme): void {
  const side = (x: number) => {
    const steel = ctx.createLinearGradient(x, 0, x + WALL, 0);
    steel.addColorStop(0, '#262d38');
    steel.addColorStop(0.35, '#9aa6b5');
    steel.addColorStop(0.55, '#c9d2dc');
    steel.addColorStop(1, '#3a4351');
    ctx.fillStyle = steel;
    ctx.fillRect(x, 0, WALL, HEIGHT);
  };
  side(0);
  side(WIDTH - WALL);
  const top = ctx.createLinearGradient(0, 0, 0, WALL);
  top.addColorStop(0, '#2a313c');
  top.addColorStop(0.4, '#b3bdc9');
  top.addColorStop(1, '#434c5a');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, WIDTH, WALL);

  // Rivets along the frame.
  const rivet = (x: number, y: number) => {
    ctx.fillStyle = 'rgb(0 0 0 / 0.45)';
    ctx.beginPath();
    ctx.arc(x + 0.6, y + 0.8, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b7684';
    ctx.beginPath();
    ctx.arc(x + 0.5, y + 0.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
  };
  for (let y = 40; y < HEIGHT; y += 64) {
    rivet(WALL / 2, y);
    rivet(WIDTH - WALL / 2, y);
  }
  for (let x = 48; x < WIDTH - 20; x += 72) rivet(x, WALL / 2);

  // A neon strip along the inside edge.
  ctx.strokeStyle = theme.edge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(WALL + 0.75, HEIGHT);
  ctx.lineTo(WALL + 0.75, WALL + 0.75);
  ctx.lineTo(WIDTH - WALL - 0.75, WALL + 0.75);
  ctx.lineTo(WIDTH - WALL - 0.75, HEIGHT);
  ctx.stroke();
  ctx.globalAlpha = 0.25;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** All the standing bricks. */
export function paintBricks(ctx: CanvasRenderingContext2D, bricks: readonly Brick[]): void {
  // Shadows first, so none falls across a neighbour.
  ctx.fillStyle = 'rgb(0 0 0 / 0.38)';
  for (const brick of bricks) {
    ctx.beginPath();
    ctx.roundRect(brick.x + 3, brick.y + 4, BRICK_W - 2, BRICK_H - 2, 3);
    ctx.fill();
  }
  for (const brick of bricks) paintBrick(ctx, brick);
}

function paintBrick(ctx: CanvasRenderingContext2D, brick: Brick): void {
  const x = brick.x + 1;
  const y = brick.y + 1;
  const w = BRICK_W - 2;
  const h = BRICK_H - 2;
  const { light, base, dark } = brick.shade;

  const body = ctx.createLinearGradient(0, y, 0, y + h);
  body.addColorStop(0, light);
  body.addColorStop(0.42, base);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();

  if (brick.kind === 'metal') paintMetal(ctx, x, y, w, h);
  else if (brick.kind === 'explosive') paintExplosive(ctx, x, y, w, h);
  else if (brick.kind === 'tough') paintStone(ctx, brick, x, y, w, h);

  // Bevelled edges: lit from the top left.
  const bevel = 3.5;
  const facet = (points: number[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0] ?? 0, points[1] ?? 0);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i] ?? 0, points[i + 1] ?? 0);
    ctx.closePath();
    ctx.fill();
  };
  const r = x + w;
  const b = y + h;
  facet(
    [x + 1, y + 1, r - 1, y + 1, r - bevel, y + bevel, x + bevel, y + bevel],
    'rgb(255 255 255 / 0.42)',
  );
  facet(
    [x + 1, y + 1, x + bevel, y + bevel, x + bevel, b - bevel, x + 1, b - 1],
    'rgb(255 255 255 / 0.22)',
  );
  facet(
    [x + 1, b - 1, x + bevel, b - bevel, r - bevel, b - bevel, r - 1, b - 1],
    'rgb(0 0 0 / 0.32)',
  );
  facet(
    [r - 1, y + 1, r - 1, b - 1, r - bevel, b - bevel, r - bevel, y + bevel],
    'rgb(0 0 0 / 0.22)',
  );

  // Glaze: a soft sheen across the top and a bright glint.
  ctx.fillStyle = 'rgb(255 255 255 / 0.16)';
  ctx.fillRect(x + bevel, y + bevel, w - bevel * 2, (h - bevel * 2) * 0.42);
  ctx.fillStyle = 'rgb(255 255 255 / 0.7)';
  ctx.beginPath();
  ctx.ellipse(x + 8, y + 5.5, 4, 1.4, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgb(0 0 0 / 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 3);
  ctx.stroke();
}

/** Brushed gold plate with a diagonal shine and bolts at each end. */
function paintMetal(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.08)';
  ctx.lineWidth = 1;
  for (let i = 2; i < h; i += 2) {
    ctx.beginPath();
    ctx.moveTo(x, y + i + 0.5);
    ctx.lineTo(x + w, y + i + 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgb(255 255 255 / 0.32)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.52, y);
  ctx.lineTo(x + w * 0.66, y);
  ctx.lineTo(x + w * 0.48, y + h);
  ctx.lineTo(x + w * 0.34, y + h);
  ctx.fill();
  ctx.restore();
  for (const bx of [x + 6, x + w - 6]) {
    ctx.fillStyle = '#5a4510';
    ctx.beginPath();
    ctx.arc(bx + 0.4, y + h / 2 + 0.6, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(bx, y + h / 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Hazard stripes round a warning light. */
function paintExplosive(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 3, y + h - 7, w - 6, 4);
  ctx.rect(x + 3, y + 3, w - 6, 3);
  ctx.clip();
  ctx.fillStyle = '#ffc928';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a1208';
  for (let i = -h; i < w; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + 4, y + h);
    ctx.lineTo(x + i + 4 + h, y);
    ctx.lineTo(x + i + h, y);
    ctx.fill();
  }
  ctx.restore();
  const cx = x + w / 2;
  const cy = y + h / 2 - 0.5;
  ctx.fillStyle = '#2a0503';
  ctx.beginPath();
  ctx.arc(cx, cy, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffc928';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Granite speckles, bolts on the toughest, and cracks for each hit taken. */
function paintStone(
  ctx: CanvasRenderingContext2D,
  brick: Brick,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const random = seeded(brick.seed + 5);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = random() < 0.5 ? 'rgb(0 0 0 / 0.16)' : 'rgb(255 255 255 / 0.18)';
    ctx.fillRect(x + 2 + random() * (w - 4), y + 2 + random() * (h - 4), 1.2, 1.2);
  }
  if (brick.max >= 3) {
    for (const [bx, by] of [
      [x + 5, y + 5],
      [x + w - 5, y + 5],
      [x + 5, y + h - 5],
      [x + w - 5, y + h - 5],
    ] as const) {
      ctx.fillStyle = '#39424e';
      ctx.beginPath();
      ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7edf3';
      ctx.fillRect(bx - 0.6, by - 0.6, 1, 1);
    }
  }
  const damage = brick.max - brick.hits;
  for (let crack = 0; crack < damage; crack++)
    paintCrack(ctx, seeded(brick.seed * 3 + crack), x, y, w, h);
}

function paintCrack(
  ctx: CanvasRenderingContext2D,
  random: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const points: number[] = [];
  let px = x + w * (0.2 + random() * 0.6);
  let py = y;
  points.push(px, py);
  while (py < y + h) {
    px += (random() - 0.5) * 9;
    py += 3 + random() * 4;
    points.push(Math.min(x + w - 2, Math.max(x + 2, px)), Math.min(y + h, py));
  }
  const line = (dx: number, dy: number) => {
    ctx.beginPath();
    ctx.moveTo((points[0] ?? 0) + dx, (points[1] ?? 0) + dy);
    for (let i = 2; i < points.length; i += 2)
      ctx.lineTo((points[i] ?? 0) + dx, (points[i + 1] ?? 0) + dy);
    // A branch off the middle.
    const mx = points[Math.floor(points.length / 4) * 2] ?? x;
    const my = points[Math.floor(points.length / 4) * 2 + 1] ?? y;
    ctx.moveTo(mx + dx, my + dy);
    ctx.lineTo(
      mx + dx + (random() < 0.5 ? -1 : 1) * (6 + random() * 6),
      my + dy + 3 + random() * 3,
    );
    ctx.stroke();
  };
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgb(255 255 255 / 0.3)';
  line(0.8, 0.8);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = 'rgb(18 22 30 / 0.85)';
  line(0, 0);
}

/** A polished steel ball, lit from above. */
export function paintBall(ctx: CanvasRenderingContext2D): void {
  const c = BALL_SPRITE / 2;
  const sphere = ctx.createRadialGradient(c - 2.2, c - 2.5, 0.4, c, c, BALL_R);
  sphere.addColorStop(0, '#ffffff');
  sphere.addColorStop(0.3, '#e4f1ff');
  sphere.addColorStop(0.75, '#8aa0bd');
  sphere.addColorStop(1, '#3a4960');
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(c, c, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgb(200 240 255 / 0.6)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(c, c, BALL_R - 0.4, 0.2, Math.PI - 0.2);
  ctx.stroke();
}

/** The halo round the ball, added onto what's behind it. */
export function paintGlow(ctx: CanvasRenderingContext2D): void {
  const c = GLOW_SPRITE / 2;
  const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
  glow.addColorStop(0, 'rgb(150 220 255 / 0.55)');
  glow.addColorStop(0.3, 'rgb(90 170 255 / 0.22)');
  glow.addColorStop(1, 'rgb(60 120 255 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, GLOW_SPRITE, GLOW_SPRITE);
}

export interface PaddleLook {
  laser: boolean;
  catching: boolean;
  time: number;
}

/** The chrome paddle with glowing energy caps at each end. */
export function drawPaddle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  look: PaddleLook,
): void {
  const h = PADDLE_H;
  const left = cx - w / 2;
  const cap = 13;

  ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
  ctx.beginPath();
  ctx.roundRect(left + 3, y + 6, w, h, h / 2);
  ctx.fill();

  if (look.laser) {
    for (const gx of [left + 7, left + w - 12]) {
      ctx.fillStyle = '#3b4250';
      ctx.fillRect(gx, y - 7, 5, 9);
      ctx.fillStyle = '#9aa4b2';
      ctx.fillRect(gx + 1, y - 7, 1.5, 9);
      ctx.fillStyle = Math.sin(look.time * 14) > 0 ? '#ff6b6b' : '#ff2d2d';
      ctx.fillRect(gx, y - 9, 5, 2);
    }
  }

  const chrome = ctx.createLinearGradient(0, y, 0, y + h);
  chrome.addColorStop(0, '#f4f8fc');
  chrome.addColorStop(0.3, '#b5c1ce');
  chrome.addColorStop(0.55, '#5d6876');
  chrome.addColorStop(0.8, '#8995a3');
  chrome.addColorStop(1, '#3c4550');
  ctx.fillStyle = chrome;
  ctx.beginPath();
  ctx.roundRect(left, y, w, h, h / 2);
  ctx.fill();

  const energy = look.laser ? ['#ffd0d0', '#ff3b3b', '#7a0808'] : ['#d6f4ff', '#27a8ff', '#0a3d7a'];
  const glowCap = ctx.createLinearGradient(0, y, 0, y + h);
  glowCap.addColorStop(0, energy[0] ?? '#fff');
  glowCap.addColorStop(0.5, energy[1] ?? '#fff');
  glowCap.addColorStop(1, energy[2] ?? '#000');
  ctx.fillStyle = glowCap;
  ctx.beginPath();
  ctx.roundRect(left, y, cap, h, [h / 2, 0, 0, h / 2]);
  ctx.roundRect(left + w - cap, y, cap, h, [0, h / 2, h / 2, 0]);
  ctx.fill();

  // Seams between the caps and the body, and a highlight along the top.
  ctx.fillStyle = 'rgb(20 26 34 / 0.7)';
  ctx.fillRect(left + cap, y + 1, 1.5, h - 2);
  ctx.fillRect(left + w - cap - 1.5, y + 1, 1.5, h - 2);
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.fillRect(left + cap + 4, y + 2, w - cap * 2 - 8, 1.5);

  if (look.catching) {
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(look.time * 6);
    ctx.fillStyle = '#6dff94';
    ctx.fillRect(left + cap + 3, y - 1.5, w - cap * 2 - 6, 2.5);
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = 'rgb(10 14 20 / 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(left + 0.5, y + 0.5, w - 1, h - 1, h / 2);
  ctx.stroke();
}

export const CAPSULE_W = 34;
export const CAPSULE_H = 14;

/** A falling power-up pill with its letter and a band of light rolling over it. */
export function drawCapsule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  type: PowerType,
  time: number,
): void {
  const style = POWERS[type];
  const left = x - CAPSULE_W / 2;
  const top = y - CAPSULE_H / 2;
  const r = CAPSULE_H / 2;

  ctx.fillStyle = 'rgb(0 0 0 / 0.35)';
  ctx.beginPath();
  ctx.roundRect(left + 2, top + 4, CAPSULE_W, CAPSULE_H, r);
  ctx.fill();

  const body = ctx.createLinearGradient(0, top, 0, top + CAPSULE_H);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.35, style.color);
  body.addColorStop(1, style.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(left, top, CAPSULE_W, CAPSULE_H, r);
  ctx.fill();

  ctx.save();
  ctx.clip();
  const band = ((time * 50) % (CAPSULE_W + 16)) - 8;
  ctx.fillStyle = 'rgb(255 255 255 / 0.35)';
  ctx.fillRect(left + band, top, 5, CAPSULE_H);
  ctx.restore();

  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = style.dark;
  ctx.strokeText(style.letter, x, y + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(style.letter, x, y + 0.5);

  ctx.strokeStyle = 'rgb(0 0 0 / 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(left + 0.5, top + 0.5, CAPSULE_W - 1, CAPSULE_H - 1, r);
  ctx.stroke();
}
