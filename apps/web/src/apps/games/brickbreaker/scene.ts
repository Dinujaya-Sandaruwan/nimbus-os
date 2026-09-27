/**
 * What Brick Breaker draws over the playfield each frame: laser bolts,
 * explosions, the power-up timers and the level banners.
 */
import { HEIGHT, WALL, WIDTH } from './levels';
import { POWERS, TIMED, type PowerType } from './powers';

export interface Point {
  x: number;
  y: number;
}

export interface Blast extends Point {
  age: number;
}

/** Seconds an explosion's fireball lasts. */
export const BLAST_TIME = 0.45;
export const EMBER_SPRITE = 30;

export function drawBolts(ctx: CanvasRenderingContext2D, bolts: readonly Point[]): void {
  if (bolts.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const bolt of bolts) {
    ctx.fillStyle = 'rgb(255 60 60 / 0.35)';
    ctx.fillRect(bolt.x - 3, bolt.y - 4, 6, 20);
    ctx.fillStyle = '#ffe0e0';
    ctx.fillRect(bolt.x - 1, bolt.y, 2, 14);
  }
  ctx.restore();
}

/** Fireballs swelling and fading, each ringed by its shock wave. */
export function drawBlasts(ctx: CanvasRenderingContext2D, blasts: readonly Blast[]): void {
  if (blasts.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const blast of blasts) {
    const t = blast.age / BLAST_TIME;
    const r = 14 + t * 70;
    const fire = ctx.createRadialGradient(blast.x, blast.y, 0, blast.x, blast.y, r);
    fire.addColorStop(0, `rgb(255 245 200 / ${0.9 * (1 - t)})`);
    fire.addColorStop(0.4, `rgb(255 150 40 / ${0.55 * (1 - t)})`);
    fire.addColorStop(1, 'rgb(255 60 0 / 0)');
    ctx.fillStyle = fire;
    ctx.fillRect(blast.x - r, blast.y - r, r * 2, r * 2);
    ctx.strokeStyle = `rgb(255 220 150 / ${0.7 * (1 - t)})`;
    ctx.lineWidth = 3 * (1 - t) + 0.5;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** The red glow of an explosive brick's warning light. */
export function paintEmber(ctx: CanvasRenderingContext2D): void {
  const c = EMBER_SPRITE / 2;
  const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
  glow.addColorStop(0, 'rgb(255 230 160 / 0.95)');
  glow.addColorStop(0.18, 'rgb(255 120 40 / 0.7)');
  glow.addColorStop(0.5, 'rgb(255 40 20 / 0.2)');
  glow.addColorStop(1, 'rgb(255 0 0 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, EMBER_SPRITE, EMBER_SPRITE);
}

/** Rings along the floor for the powers running, emptying as they run out. */
export function drawTimers(
  ctx: CanvasRenderingContext2D,
  timers: Record<PowerType, number>,
  time: number,
): void {
  let x = WALL + 18;
  const y = HEIGHT - 13;
  ctx.save();
  ctx.font = '800 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const type of TIMED) {
    const left = timers[type];
    if (left <= 0) continue;
    const style = POWERS[type];
    // The last three seconds blink.
    ctx.globalAlpha = left < 3 && Math.floor(time * 6) % 2 === 0 ? 0.45 : 1;
    ctx.fillStyle = 'rgb(0 0 0 / 0.55)';
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = style.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 8, -Math.PI / 2, -Math.PI / 2 + (left / style.duration) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(style.letter, x, y + 0.5);
    x += 24;
  }
  ctx.restore();
}

export type Banner =
  | { kind: 'clear'; bonus: number; grow: number }
  | { kind: 'intro'; level: number; name: string; fade: number; hint: boolean };

/** The level's name as it starts, the launch hint, and "Level Clear". */
export function drawBanner(ctx: CanvasRenderingContext2D, banner: Banner): void {
  const y = HEIGHT * 0.62;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const text = (value: string, at: number, font: string, color: string) => {
    ctx.font = font;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgb(0 0 0 / 0.6)';
    ctx.strokeText(value, WIDTH / 2, at);
    ctx.fillStyle = color;
    ctx.fillText(value, WIDTH / 2, at);
  };
  if (banner.kind === 'clear') {
    ctx.globalAlpha = banner.grow;
    const size = Math.round(24 + 14 * banner.grow);
    text('LEVEL CLEAR', y - 10, `900 ${size}px system-ui, sans-serif`, '#ffe27a');
    text(
      `Bonus +${banner.bonus.toLocaleString()}`,
      y + 26,
      '700 15px system-ui, sans-serif',
      '#fff',
    );
  } else {
    if (banner.fade > 0) {
      ctx.globalAlpha = banner.fade;
      text(`LEVEL ${banner.level}`, y - 10, '900 34px system-ui, sans-serif', '#ffffff');
      text(banner.name, y + 22, '600 14px system-ui, sans-serif', '#9ad8ff');
    }
    if (banner.hint) {
      ctx.globalAlpha = 0.9;
      text('Click or press Space to launch', y + 58, '600 13px system-ui, sans-serif', '#dfe8f2');
    }
  }
  ctx.restore();
}
