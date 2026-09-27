/**
 * Painting helpers, and the space art printed on the playfield: a nebula,
 * stars, a ringed planet, a moon and a comet.
 */
import { APRON_Y, HEIGHT, WIDTH } from './table';

/** A repeatable random sequence, so the art is the same every time. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function polygon(ctx: CanvasRenderingContext2D, points: number[][]): void {
  ctx.beginPath();
  points.forEach(([x = 0, y = 0], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

export function glow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgb(0 0 0 / 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(angle) * d, y + Math.sin(angle) * d);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/* ---------------------------------------------------------------- Space */

export function paintSpace(ctx: CanvasRenderingContext2D): void {
  const random = seeded(7);
  const sky = ctx.createLinearGradient(0, 0, 0, APRON_Y);
  sky.addColorStop(0, '#070b24');
  sky.addColorStop(0.45, '#120a2c');
  sky.addColorStop(1, '#0a0716');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Nebula: broad washes of colour, then many soft puffs along them.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const washes: [number, number, number, string][] = [
    [80, 300, 230, 'rgb(214 40 120 / 0.34)'],
    [330, 170, 210, 'rgb(0 170 210 / 0.28)'],
    [260, 520, 250, 'rgb(110 40 190 / 0.34)'],
    [110, 620, 140, 'rgb(255 110 60 / 0.16)'],
    [220, 60, 160, 'rgb(60 90 255 / 0.2)'],
  ];
  for (const [x, y, r, color] of washes) glow(ctx, x, y, r, color);
  const hues = [
    'rgb(255 70 150 / 0.08)',
    'rgb(80 200 255 / 0.07)',
    'rgb(150 90 255 / 0.08)',
    'rgb(255 150 90 / 0.05)',
  ];
  for (let i = 0; i < 140; i++) {
    // Puffs follow a lazy S down the table, as a nebula's filaments do.
    const t = random();
    const x = 210 + Math.sin(t * 6.2 + 1) * 130 + (random() - 0.5) * 120;
    const y = t * 700 + (random() - 0.5) * 80;
    glow(ctx, x, y, 20 + random() * 70, hues[i % hues.length] ?? '#fff');
  }
  ctx.restore();

  // Dark dust lanes across the glow.
  for (let i = 0; i < 40; i++) {
    const t = random();
    glow(
      ctx,
      60 + t * 300 + (random() - 0.5) * 60,
      380 + Math.sin(t * 5) * 90 + (random() - 0.5) * 40,
      12 + random() * 36,
      'rgb(4 2 12 / 0.28)',
    );
  }

  // Stars, a few with glints.
  for (let i = 0; i < 420; i++) {
    const x = random() * WIDTH;
    const y = random() * APRON_Y;
    const size = random() < 0.9 ? 0.5 + random() * 0.8 : 1.2 + random();
    ctx.globalAlpha = 0.3 + random() * 0.7;
    ctx.fillStyle = random() < 0.2 ? '#ffd9b0' : random() < 0.3 ? '#b8dcff' : '#ffffff';
    ctx.fillRect(x, y, size, size);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 14; i++) {
    const x = random() * WIDTH;
    const y = random() * (APRON_Y - 60);
    glow(ctx, x, y, 7, 'rgb(200 225 255 / 0.55)');
    ctx.strokeStyle = 'rgb(230 240 255 / 0.55)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x, y + 6);
    ctx.stroke();
  }

  paintPlanet(ctx, 106, 444, 28);
  paintMoon(ctx, 306, 300, 9);
  paintComet(ctx);
}

function paintPlanet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const tilt = -0.35;
  // Back half of the ring, behind the planet.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.strokeStyle = 'rgb(255 214 150 / 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.5, 0, Math.PI, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  glow(ctx, x, y, r * 1.7, 'rgb(255 150 90 / 0.25)');
  const body = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
  body.addColorStop(0, '#ffd8a8');
  body.addColorStop(0.45, '#e0773f');
  body.addColorStop(0.85, '#7b2c3a');
  body.addColorStop(1, '#2b0f24');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // Cloud bands.
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.25;
  ctx.strokeStyle = '#5a1e2c';
  for (let i = -3; i <= 3; i++) {
    ctx.lineWidth = 2 + (i % 2 === 0 ? 2 : 0);
    ctx.beginPath();
    ctx.ellipse(x, y + i * 7, r * 1.2, 3, tilt, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Front half of the ring.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const ring = ctx.createLinearGradient(-r * 2, 0, r * 2, 0);
  ring.addColorStop(0, 'rgb(255 220 170 / 0.2)');
  ring.addColorStop(0.5, 'rgb(255 236 200 / 0.8)');
  ring.addColorStop(1, 'rgb(255 220 170 / 0.25)');
  ctx.strokeStyle = ring;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.9, r * 0.5, 0, 0, Math.PI);
  ctx.stroke();
  ctx.strokeStyle = 'rgb(120 60 40 / 0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.62, r * 0.4, 0, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}

function paintMoon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  glow(ctx, x, y, r * 2.2, 'rgb(150 200 255 / 0.2)');
  const body = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 1, x, y, r);
  body.addColorStop(0, '#e8f1ff');
  body.addColorStop(0.6, '#8ea4c8');
  body.addColorStop(1, '#2b3654');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgb(40 50 80 / 0.35)';
  for (const [dx, dy, s] of [
    [-2, 2, 2],
    [3, -1, 1.4],
    [1, 4, 1.1],
  ] as const) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintComet(ctx: CanvasRenderingContext2D): void {
  const [x, y] = [262, 372];
  const tail = ctx.createLinearGradient(x, y, x + 70, y - 34);
  tail.addColorStop(0, 'rgb(200 240 255 / 0.7)');
  tail.addColorStop(1, 'rgb(120 200 255 / 0)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(x, y - 2);
  ctx.lineTo(x + 72, y - 40);
  ctx.lineTo(x + 76, y - 28);
  ctx.lineTo(x, y + 2);
  ctx.closePath();
  ctx.fill();
  glow(ctx, x, y, 8, 'rgb(220 245 255 / 0.9)');
}
