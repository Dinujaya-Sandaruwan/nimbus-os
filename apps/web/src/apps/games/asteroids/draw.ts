/**
 * Drawing for Space Rocks: a vector monitor's glowing lines over deep
 * space, and the tube's glass in front. The backdrop and glass are
 * painted once into layers; each frame only traces lines.
 */
import { Layer } from '../engine';
import {
  HEIGHT,
  SAUCER_DOME,
  SAUCER_HULL,
  SAUCER_RIM,
  SHIP,
  WIDTH,
  wrapOffsets,
  type Debris,
  type Rock,
  type Saucer,
  type Shape,
  type Ship,
} from './geometry';

/** Phosphor colours: the halo around each kind of line and its hot core. */
export const INK = {
  rock: { glow: '#5aa8ff', core: '#e6f3ff' },
  ship: { glow: '#6ff0ff', core: '#ffffff' },
  flame: { glow: '#ff7a2e', core: '#ffe0a3' },
  saucer: { glow: '#7dff5c', core: '#ecffe2' },
} as const;

export const ROCK_SPARKS = ['#cfe6ff', '#8fc4ff', '#ffffff', '#6aa0e8'];
export const SHIP_SPARKS = ['#ffffff', '#9ff6ff', '#ffd08a', '#ff8a3d'];
export const SAUCER_SPARKS = ['#d8ffc9', '#7dff5c', '#ffffff', '#3fd33a'];
export const FLAME_SPARKS = ['#ffcf7a', '#ff9b45', '#ff6a2a'];

const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
export const TEXT_FONT = `700 13px ${MONO}`;
const BANNER_FONT = `700 30px ${MONO}`;
const SUB_FONT = `600 12px ${MONO}`;

/** Adds an outline to the current path, turned by `angle` and scaled. */
export function traceShape(
  ctx: CanvasRenderingContext2D,
  shape: Shape,
  x: number,
  y: number,
  angle: number,
  scale = 1,
  closed = true,
): void {
  const cos = Math.cos(angle) * scale;
  const sin = Math.sin(angle) * scale;
  for (let i = 0; i < shape.length; i += 2) {
    const lx = shape[i] ?? 0;
    const ly = shape[i + 1] ?? 0;
    const px = x + lx * cos - ly * sin;
    const py = y + lx * sin + ly * cos;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  if (closed) ctx.closePath();
}

/**
 * Strokes the current path as a phosphor line: a wide faint halo, a
 * softer inner glow, then the bright core. Use with 'lighter' compositing.
 */
export function glow(
  ctx: CanvasRenderingContext2D,
  ink: { glow: string; core: string },
  width = 1.4,
  alpha = 1,
): void {
  ctx.strokeStyle = ink.glow;
  ctx.globalAlpha = 0.07 * alpha;
  ctx.lineWidth = width * 7;
  ctx.stroke();
  ctx.globalAlpha = 0.2 * alpha;
  ctx.lineWidth = width * 3;
  ctx.stroke();
  ctx.strokeStyle = ink.core;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** A glowing dot, for shots, painted once and stamped. */
export function dotSprite(core: string, halo: string): Layer {
  const size = 18;
  return new Layer(size, size, (ctx) => {
    const c = size / 2;
    const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
    gradient.addColorStop(0, core);
    gradient.addColorStop(0.18, core);
    gradient.addColorStop(0.32, halo);
    gradient.addColorStop(1, 'rgb(0 0 0 / 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
}

/** A repeatable pseudo-random sequence, so the sky is the same every time. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Deep space: a dark gradient, faint nebulae and a field of stars. */
export function paintSpace(ctx: CanvasRenderingContext2D): void {
  const sky = ctx.createLinearGradient(0, 0, WIDTH * 0.3, HEIGHT);
  sky.addColorStop(0, '#060818');
  sky.addColorStop(0.55, '#04050f');
  sky.addColorStop(1, '#070514');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const random = seeded(1979);
  const clouds: [number, number, number, string][] = [
    [0.22, 0.28, 300, '96 70 200'],
    [0.78, 0.7, 340, '30 110 170'],
    [0.62, 0.18, 200, '170 60 140'],
    [0.3, 0.82, 240, '40 80 160'],
    [0.9, 0.3, 180, '110 60 190'],
  ];
  ctx.globalCompositeOperation = 'lighter';
  for (const [fx, fy, radius, rgb] of clouds) {
    // Each nebula is a few overlapping puffs, so it isn't a perfect disc.
    for (let puff = 0; puff < 4; puff++) {
      const x = fx * WIDTH + (random() - 0.5) * radius * 0.8;
      const y = fy * HEIGHT + (random() - 0.5) * radius * 0.6;
      const r = radius * (0.45 + random() * 0.5);
      const cloud = ctx.createRadialGradient(x, y, 0, x, y, r);
      cloud.addColorStop(0, `rgb(${rgb} / ${0.05 + random() * 0.04})`);
      cloud.addColorStop(1, `rgb(${rgb} / 0)`);
      ctx.fillStyle = cloud;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  const tints = ['255 255 255', '200 220 255', '255 236 210', '180 200 255'];
  for (let i = 0; i < 420; i++) {
    const x = random() * WIDTH;
    const y = random() * HEIGHT;
    const size = random() < 0.9 ? 0.5 + random() * 0.7 : 1.2 + random() * 0.6;
    ctx.fillStyle = `rgb(${tints[i % tints.length] ?? '255 255 255'} / ${0.2 + random() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, size / 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // A few bright stars with a soft halo and diffraction spikes.
  for (let i = 0; i < 9; i++) {
    const x = random() * WIDTH;
    const y = random() * HEIGHT;
    const r = 5 + random() * 7;
    const halo = ctx.createRadialGradient(x, y, 0, x, y, r);
    halo.addColorStop(0, 'rgb(255 255 255 / 0.9)');
    halo.addColorStop(0.15, 'rgb(190 215 255 / 0.35)');
    halo.addColorStop(1, 'rgb(190 215 255 / 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.strokeStyle = 'rgb(200 220 255 / 0.25)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x - r * 1.3, y);
    ctx.lineTo(x + r * 1.3, y);
    ctx.moveTo(x, y - r * 1.3);
    ctx.lineTo(x, y + r * 1.3);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** The tube's glass: faint scan lines, a vignette and a reflection. */
export function paintGlass(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = 'rgb(0 0 0 / 0.1)';
  for (let y = 0; y < HEIGHT; y += 3) ctx.fillRect(0, y, WIDTH, 1);

  const vignette = ctx.createRadialGradient(
    WIDTH / 2,
    HEIGHT / 2,
    HEIGHT * 0.45,
    WIDTH / 2,
    HEIGHT / 2,
    WIDTH * 0.72,
  );
  vignette.addColorStop(0, 'rgb(0 0 0 / 0)');
  vignette.addColorStop(1, 'rgb(0 0 0 / 0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const sheen = ctx.createLinearGradient(0, 0, WIDTH * 0.5, HEIGHT * 0.6);
  sheen.addColorStop(0, 'rgb(255 255 255 / 0.035)');
  sheen.addColorStop(1, 'rgb(255 255 255 / 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

/** Stars that twinkle, as x, y, phase and speed. */
const TWINKLES = (() => {
  const random = seeded(42);
  const stars = new Float32Array(28 * 4);
  for (let i = 0; i < stars.length; i += 4) {
    stars[i] = random() * WIDTH;
    stars[i + 1] = random() * HEIGHT;
    stars[i + 2] = random() * Math.PI * 2;
    stars[i + 3] = 0.6 + random() * 2.2;
  }
  return stars;
})();

export function drawTwinkles(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.fillStyle = '#e8f0ff';
  for (let i = 0; i < TWINKLES.length; i += 4) {
    const x = TWINKLES[i] ?? 0;
    const y = TWINKLES[i + 1] ?? 0;
    const phase = TWINKLES[i + 2] ?? 0;
    const speed = TWINKLES[i + 3] ?? 1;
    ctx.globalAlpha = 0.15 + 0.75 * Math.abs(Math.sin(time * speed + phase)) ** 3;
    ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
}

const GLOW_OFFSETS = [
  [-1.5, 0],
  [1.5, 0],
  [0, -1.5],
  [0, 1.5],
] as const;

/** Big glowing text in the middle of the screen, e.g. "WAVE 3". */
export function drawBanner(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  alpha: number,
): void {
  if (alpha <= 0) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalCompositeOperation = 'lighter';
  ctx.font = BANNER_FONT;
  ctx.fillStyle = INK.rock.glow;
  ctx.globalAlpha = 0.25 * alpha;
  for (const [dx, dy] of GLOW_OFFSETS) ctx.fillText(title, WIDTH / 2 + dx, HEIGHT / 2 - 12 + dy);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = INK.rock.core;
  ctx.fillText(title, WIDTH / 2, HEIGHT / 2 - 12);
  if (subtitle) {
    ctx.font = SUB_FONT;
    ctx.globalAlpha = 0.7 * alpha;
    ctx.fillText(subtitle, WIDTH / 2, HEIGHT / 2 + 20);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/**
 * The rocks: filled dark so they hide the stars behind them, then glowing
 * at their edges. Leaves 'lighter' compositing on for the lines after.
 */
export function drawRocks(ctx: CanvasRenderingContext2D, rocks: readonly Rock[]): void {
  ctx.beginPath();
  for (const rock of rocks) {
    const offsets = wrapOffsets(rock.x, rock.y, rock.outer + 4);
    for (let k = 0; k < offsets.length; k += 2) {
      const x = rock.x + (offsets[k] ?? 0);
      const y = rock.y + (offsets[k + 1] ?? 0);
      traceShape(ctx, rock.shape, x, y, rock.angle);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgb(3 5 14 / 0.88)';
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, INK.rock, 1.5);
}

/** The ship, with a flickering flame while it thrusts. */
export function drawShip(ctx: CanvasRenderingContext2D, ship: Ship, time: number): void {
  if (!ship.alive || ship.hyper > 0) return;
  // A fresh ship blinks while it is protected.
  if (ship.shield > 0 && Math.floor(ship.shield * 10) % 2 === 0) return;
  const offsets = wrapOffsets(ship.x, ship.y, 20);
  ctx.beginPath();
  for (let k = 0; k < offsets.length; k += 2) {
    const x = ship.x + (offsets[k] ?? 0);
    const y = ship.y + (offsets[k + 1] ?? 0);
    traceShape(ctx, SHIP, x, y, ship.angle);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgb(3 5 14 / 0.9)';
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, INK.ship, 1.5);

  if (!ship.thrusting || Math.floor(time * 30) % 3 === 0) return;
  const reach = 7 + Math.random() * 9;
  const cos = Math.cos(ship.angle);
  const sin = Math.sin(ship.angle);
  ctx.beginPath();
  for (let k = 0; k < offsets.length; k += 2) {
    const x = ship.x + (offsets[k] ?? 0);
    const y = ship.y + (offsets[k + 1] ?? 0);
    ctx.moveTo(x - 7 * cos + 4 * sin, y - 7 * sin - 4 * cos);
    ctx.lineTo(x - (7 + reach) * cos, y - (7 + reach) * sin);
    ctx.lineTo(x - 7 * cos - 4 * sin, y - 7 * sin + 4 * cos);
  }
  glow(ctx, INK.flame, 1.3);
}

/** A saucer's hull, rim and dome, with running lights chasing round it. */
export function drawSaucer(ctx: CanvasRenderingContext2D, saucer: Saucer, time: number): void {
  const offsets = wrapOffsets(saucer.x, saucer.y, saucer.radius + 4, false);
  ctx.beginPath();
  for (let k = 0; k < offsets.length; k += 2) {
    const x = saucer.x + (offsets[k] ?? 0);
    const y = saucer.y + (offsets[k + 1] ?? 0);
    traceShape(ctx, SAUCER_HULL, x, y, 0, saucer.radius);
    traceShape(ctx, SAUCER_RIM, x, y, 0, saucer.radius, false);
    traceShape(ctx, SAUCER_DOME, x, y, 0, saucer.radius, false);
  }
  glow(ctx, INK.saucer, saucer.small ? 1.2 : 1.5);

  const lit = Math.floor(time * 10) % 3;
  ctx.fillStyle = INK.saucer.core;
  for (let i = 0; i < 3; i++) {
    ctx.globalAlpha = i === lit ? 1 : 0.25;
    const x = saucer.x + (i - 1) * saucer.radius * 0.45;
    ctx.fillRect(x - 1.2, saucer.y + saucer.radius * 0.15 - 1.2, 2.4, 2.4);
  }
  ctx.globalAlpha = 1;
}

/** Wreckage: glowing line segments tumbling apart and fading. */
export function drawDebris(ctx: CanvasRenderingContext2D, debris: readonly Debris[]): void {
  for (const piece of debris) {
    const cos = Math.cos(piece.angle) * piece.half;
    const sin = Math.sin(piece.angle) * piece.half;
    const fade = Math.min(1, (piece.life / piece.ttl) * 1.5);
    ctx.beginPath();
    ctx.moveTo(piece.x - cos, piece.y - sin);
    ctx.lineTo(piece.x + cos, piece.y + sin);
    ctx.strokeStyle = piece.color;
    ctx.globalAlpha = 0.18 * fade;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.globalAlpha = fade;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** A pulsing ring where the next ship waits for the rocks to clear the middle. */
export function drawWaiting(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.arc(WIDTH / 2, HEIGHT / 2, 22, 0, Math.PI * 2);
  glow(ctx, INK.ship, 1, 0.25 + 0.2 * Math.sin(time * 6));
  ctx.globalCompositeOperation = 'source-over';
}
