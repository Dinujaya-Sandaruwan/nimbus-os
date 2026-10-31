import { type CanvasTexture, type Texture } from 'three';

import {
  canvasTexture,
  createCanvas,
  normalTexture,
  paintField,
  wrapText,
} from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';
import { HAND_FONT } from '@/intro/shared/textures/stickyNote';

/** Cork: warm speckled granules, with a normal map so it catches the fairy lights. */
export function corkMaps() {
  const size = 512;
  const field = fbm(size, { cellsX: 64, octaves: 3, gain: 0.55, seed: 21 });
  const { canvas, ctx } = createCanvas(size);
  paintField(ctx, field, size, [104, 66, 36], [176, 128, 80]);
  const rng = createRng(22);
  for (let i = 0; i < 5000; i++) {
    const dark = rng() > 0.4;
    ctx.fillStyle = dark
      ? `rgba(55, 30, 12, ${0.25 + rng() * 0.3})`
      : `rgba(215, 170, 115, ${rng() * 0.3})`;
    const r = 0.6 + rng() * 1.6;
    ctx.fillRect(rng() * size, rng() * size, r, r);
  }
  return {
    map: canvasTexture(canvas, { repeat: [2, 1.6] }),
    normalMap: normalTexture(field, size, 2.2, { repeat: [2, 1.6] }),
  };
}

/** Pixel layout of the notice sheet; the link hotspot is built from `button`. */
export const NOTICE_CANVAS = { width: 920, height: 1200 } as const;
export const NOTICE_BUTTON = { x: 70, y: 995, width: 580, height: 92 } as const;

function check(ctx: CanvasRenderingContext2D, x: number, y: number, ok: boolean): void {
  ctx.save();
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = ok ? '#1f7a4a' : '#c0392b';
  ctx.beginPath();
  if (ok) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + 11, y + 12);
    ctx.lineTo(x + 32, y - 14);
  } else {
    ctx.moveTo(x + 2, y - 12);
    ctx.lineTo(x + 26, y + 12);
    ctx.moveTo(x + 26, y - 12);
    ctx.lineTo(x + 2, y + 12);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * The printed notice. Redrawn when the link is hovered, so it returns a
 * function that repaints the same canvas.
 */
export function noticeTexture(): { texture: CanvasTexture; draw: (hovered: boolean) => void } {
  const { width, height } = NOTICE_CANVAS;
  const { canvas, ctx } = createCanvas(width, height);

  // Paper fibre and a couple of fold lines, computed once.
  const fibre = fbm(256, { cellsX: 32, octaves: 3, seed: 91 });
  const paper = createCanvas(256).ctx;
  paintField(paper, fibre, 256, [232, 226, 212], [248, 245, 236]);

  const draw = (hovered: boolean): void => {
    ctx.drawImage(paper.canvas, 0, 0, width, height);
    const fold = ctx.createLinearGradient(0, height * 0.5 - 6, 0, height * 0.5 + 6);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.5, 'rgba(0,0,0,0.07)');
    fold.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fold;
    ctx.fillRect(0, height * 0.5 - 6, width, 12);

    const ink = '#1b1d24';
    const muted = '#5a5f6b';
    const left = 70;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';

    ctx.fillStyle = muted;
    ctx.font = '600 26px "Inter Variable", sans-serif';
    ctx.fillText('NIMBUS OS  ·  BEFORE YOU BOOT', left, 118);

    // Rubber stamp.
    ctx.save();
    ctx.translate(700, 120);
    ctx.rotate(-0.12);
    ctx.strokeStyle = 'rgba(196, 38, 38, 0.85)';
    ctx.fillStyle = 'rgba(196, 38, 38, 0.85)';
    ctx.lineWidth = 6;
    ctx.strokeRect(-120, -48, 240, 96);
    ctx.font = '800 58px "Inter Variable", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NOTICE', 0, 20);
    ctx.restore();

    ctx.fillStyle = ink;
    ctx.font = '800 104px "Inter Variable", sans-serif';
    ctx.fillText('Heavy site', left - 4, 270);
    ctx.fillText('ahead.', left - 4, 372);

    ctx.fillStyle = '#2b2f38';
    ctx.font = '400 35px "Inter Variable", sans-serif';
    const afterBody = wrapText(
      ctx,
      'Behind this room is Nimbus OS — a full operating system that boots inside your browser. It downloads a lot and leans hard on your hardware.',
      left,
      448,
      width - left * 2,
      49,
    );

    const items: [boolean, string][] = [
      [true, 'Best on a desktop or laptop'],
      [true, 'A recent Chrome, Edge, Firefox or Safari'],
      [false, 'Phones and low-end devices will struggle'],
    ];
    ctx.font = '600 34px "Inter Variable", sans-serif';
    items.forEach(([ok, text], index) => {
      const y = afterBody + 36 + index * 60;
      check(ctx, left, y - 12, ok);
      ctx.fillStyle = ink;
      ctx.fillText(text, left + 56, y);
    });

    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(left, 912);
    ctx.lineTo(width - left, 912);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = ink;
    ctx.font = '600 36px "Inter Variable", sans-serif';
    ctx.fillText('Only here to meet the developer?', left, 970);

    const b = NOTICE_BUTTON;
    ctx.fillStyle = hovered ? '#3552d8' : ink;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.width, b.height, 18);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 40px "Inter Variable", sans-serif';
    ctx.fillText(hovered ? 'About the developer  ↗' : 'About the developer  →', b.x + 36, b.y + 60);
    ctx.fillStyle = muted;
    ctx.font = '400 26px "Inter Variable", sans-serif';
    ctx.fillText(
      'A light page. No OS, no waiting.',
      b.x + b.width + 24,
      b.y + 38,
      width - b.x - b.width - 40,
    );

    ctx.save();
    ctx.translate(left + 6, 1160);
    ctx.rotate(-0.025);
    ctx.fillStyle = '#23409e';
    ctx.font = `700 54px ${HAND_FONT}`;
    ctx.fillText('p.s. ready? hit the power button on the PC  →', 0, 0, width - left * 2);
    ctx.restore();

    texture.needsUpdate = true;
  };

  const texture = canvasTexture(canvas);
  draw(false);
  return { texture, draw };
}

/** A polaroid: a little procedural "photo" and a handwritten caption. */
export function polaroidTexture(kind: 'mountains' | 'terminal', caption: string): Texture {
  const width = 300;
  const height = 360;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = '#f2efe8';
  ctx.fillRect(0, 0, width, height);
  const px = 20;
  const py = 20;
  const pw = width - 40;
  const ph = 260;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.clip();
  if (kind === 'mountains') {
    const sky = ctx.createLinearGradient(0, py, 0, py + ph);
    sky.addColorStop(0, '#2b3a7a');
    sky.addColorStop(0.55, '#e0785a');
    sky.addColorStop(1, '#f6c177');
    ctx.fillStyle = sky;
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = '#fbe3a4';
    ctx.beginPath();
    ctx.arc(px + pw * 0.62, py + ph * 0.6, 26, 0, Math.PI * 2);
    ctx.fill();
    const ridges: [string, number, number][] = [
      ['#5b3a6e', 0.62, 1],
      ['#2e2446', 0.75, 2],
    ];
    for (const [color, base, seed] of ridges) {
      const rng = createRng(seed);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(px, py + ph);
      for (let x = 0; x <= pw; x += 20) ctx.lineTo(px + x, py + ph * base - rng() * 50);
      ctx.lineTo(px + pw, py + ph);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(px, py, pw, ph);
    ctx.font = '500 15px "JetBrains Mono Variable", monospace';
    const lines = [
      '$ pnpm dev',
      '  ready in 312 ms',
      '$ git commit -m',
      '  "it works??"',
      '$ ./boot nimbus',
      '  [ OK ] kernel',
      '  [ OK ] desktop',
      '$ _',
    ];
    lines.forEach((line, index) => {
      ctx.fillStyle = line.startsWith('$') ? '#7ee787' : '#c9d1d9';
      ctx.fillText(line, px + 14, py + 30 + index * 29);
    });
  }
  ctx.restore();
  // Gloss and a little fading.
  const sheen = ctx.createLinearGradient(px, py, px + pw, py + ph);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(px, py, pw, ph);

  ctx.fillStyle = '#2a2d3a';
  ctx.font = `600 38px ${HAND_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(caption, width / 2, 330);
  return canvasTexture(canvas);
}
