import { type CanvasTexture, type Texture } from 'three';

import {
  canvasTexture,
  createCanvas,
  normalTexture,
  paintField,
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

/** Pixel size of the notice sheet. */
export const NOTICE_CANVAS = { width: 920, height: 1200 } as const;

/** Ruled paper: the first rule, the gap between rules, and the red margin. */
const RULE_TOP = 150;
const RULE_GAP = 60;
const MARGIN_X = 104;
const WRITE_X = 126;
const WRITE_RIGHT = 860;
const FONT_SIZE = 47;

/** Blue-black ballpoint, and the brighter blue the link turns under the cursor. */
const INK = [28, 36, 78] as const;
const LINK_HOVER = [33, 78, 214] as const;

const GREETING = 'Hey there,';
const BODY =
  'before you press that power button, a quick heads-up. Behind this room is Nimbus OS, a whole operating system (real Linux, running in an emulator) that boots right here in your browser. It has to download a lot first and then leans hard on your CPU and memory, so it will feel slow on older or low-end machines, and phones will really struggle. A recent laptop or desktop with Chrome, Edge, Firefox or Safari gives it the best chance. Thanks for your patience!';
const SIGNATURE = '— Dinujaya';
const LINK_LEAD = 'Only here to meet me?';
const LINK_TEXT = 'Take the light page →';
const POSTSCRIPT = 'p.s. the power button is on the PC, down to the right';

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Writes words along one ruled line the way a hand does: each word sits a
 * pixel or two off the rule and leans a hair, the line drifts slightly
 * uphill, and the pen presses harder on some words than others.
 */
function handLine(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  words: string[],
  x: number,
  baseline: number,
  ink: readonly [number, number, number],
): number {
  const space = ctx.measureText(' ').width * 0.95;
  const drift = (rng() - 0.6) * 0.006;
  let cursor = x;
  for (const word of words) {
    const w = ctx.measureText(word).width;
    const alpha = 0.8 + rng() * 0.18;
    const shade = 0.85 + rng() * 0.25;
    ctx.save();
    ctx.translate(cursor, baseline + (cursor - x) * drift + (rng() - 0.5) * 3.2);
    ctx.rotate((rng() - 0.5) * 0.03);
    ctx.fillStyle = `rgba(${ink.map((c) => Math.round(c * shade)).join(',')},${alpha.toFixed(2)})`;
    ctx.fillText(word, 0, 0);
    ctx.restore();
    cursor += w + space * (0.9 + rng() * 0.25);
  }
  return cursor - space;
}

/** Breaks `text` into lines of words that fit between `x` and `right`. */
function wrapWords(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  first = 0,
): string[][] {
  const lines: string[][] = [[]];
  let used = first;
  const space = ctx.measureText(' ').width;
  for (const word of text.split(' ')) {
    const w = ctx.measureText(word).width;
    const line = lines[lines.length - 1] ?? [];
    if (line.length > 0 && used + space + w > width) {
      lines.push([word]);
      used = w;
    } else {
      line.push(word);
      used += (line.length > 1 ? space : 0) + w;
    }
  }
  return lines;
}

/** A pen stroke from (x0, y) to (x1, y) that wanders like a hand-drawn underline. */
function handUnderline(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  x0: number,
  x1: number,
  y: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(x0 - 4, y + (rng() - 0.5) * 2);
  const steps = 4;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    ctx.quadraticCurveTo(
      x0 + (x1 - x0) * (t - 0.5 / steps),
      y + (rng() - 0.5) * 4,
      x0 + (x1 - x0) * t + (i === steps ? 6 : 0),
      y + (rng() - 0.5) * 2.5 - t * 2,
    );
  }
  ctx.stroke();
  ctx.restore();
}

/** A little cloud doodle, the kind drawn in a margin without lifting the pen much. */
function cloudDoodle(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x - 22, y, x - 22, y - 26, x - 2, y - 26);
  ctx.bezierCurveTo(x + 2, y - 48, x + 34, y - 50, x + 40, y - 30);
  ctx.bezierCurveTo(x + 50, y - 46, x + 76, y - 36, x + 70, y - 18);
  ctx.bezierCurveTo(x + 88, y - 16, x + 86, y + 2, x + 68, y + 1);
  ctx.lineTo(x + 2, y + 1);
  ctx.stroke();
  ctx.restore();
}

/**
 * The developer's handwritten note pinned to the board: why the OS behind
 * the room is heavy, and a way out to the light portfolio page. Redrawn when
 * the link is hovered, so it returns a function that repaints the same
 * canvas, and the link's pixel bounds for the click target.
 */
export function noticeTexture(): {
  texture: CanvasTexture;
  draw: (hovered: boolean) => void;
  link: Rect;
} {
  const { width, height } = NOTICE_CANVAS;
  const { canvas, ctx } = createCanvas(width, height);

  // Paper fibre, computed once.
  const fibre = fbm(256, { cellsX: 32, octaves: 3, seed: 91 });
  const paper = createCanvas(256).ctx;
  paintField(paper, fibre, 256, [236, 231, 218], [250, 247, 239]);

  const link: Rect = { x: 0, y: 0, width: 0, height: 0 };

  const draw = (hovered: boolean): void => {
    // The same seed every time, so hovering only changes the link's ink.
    const rng = createRng(73);
    ctx.drawImage(paper.canvas, 0, 0, width, height);

    // Faint blue rules and the red margin of a pad sheet.
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(92, 128, 196, 0.32)';
    for (let y = RULE_TOP; y < height - 20; y += RULE_GAP) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(206, 70, 70, 0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, 0);
    ctx.lineTo(MARGIN_X, height);
    ctx.stroke();

    // A faint ring where a mug once stood on it.
    ctx.save();
    ctx.strokeStyle = 'rgba(140, 96, 52, 0.07)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(790, 1080, 74, 70, 0.3, 0.4, Math.PI * 1.75);
    ctx.stroke();
    ctx.restore();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.font = `600 ${FONT_SIZE}px ${HAND_FONT}`;
    const baseline = (row: number) => RULE_TOP + row * RULE_GAP - 9;
    const writeWidth = WRITE_RIGHT - WRITE_X;
    let row = 0;

    handLine(ctx, rng, [GREETING], WRITE_X + 4, baseline(row++), INK);
    // The body starts on the next line, indented a little like a new thought.
    for (const [index, words] of wrapWords(ctx, BODY, writeWidth, 30).entries()) {
      handLine(ctx, rng, words, WRITE_X + (index === 0 ? 30 : 0), baseline(row++), INK);
    }

    // Signature, pushed right, with a cloud for Nimbus beside it.
    ctx.font = `700 ${FONT_SIZE + 4}px ${HAND_FONT}`;
    const signWidth = ctx.measureText(SIGNATURE).width;
    const signX = WRITE_RIGHT - signWidth - 120;
    handLine(ctx, rng, [SIGNATURE], signX, baseline(row), INK);
    cloudDoodle(ctx, signX + signWidth + 34, baseline(row) - 4, 'rgba(28,36,78,0.75)');
    row += 2;

    // The way out: the lead-in, then the link itself, underlined by hand.
    ctx.font = `600 ${FONT_SIZE}px ${HAND_FONT}`;
    const leadEnd = handLine(ctx, rng, LINK_LEAD.split(' '), WRITE_X, baseline(row), INK);
    ctx.font = `700 ${FONT_SIZE + 2}px ${HAND_FONT}`;
    const linkX = leadEnd + 18;
    const linkInk = hovered ? LINK_HOVER : INK;
    const linkEnd = handLine(ctx, rng, LINK_TEXT.split(' '), linkX, baseline(row), linkInk);
    handUnderline(
      ctx,
      rng,
      linkX,
      linkEnd,
      baseline(row) + 9,
      hovered ? 'rgba(33,78,214,0.9)' : 'rgba(28,36,78,0.82)',
    );
    if (hovered)
      handUnderline(ctx, rng, linkX + 6, linkEnd - 4, baseline(row) + 15, 'rgba(33,78,214,0.6)');
    link.x = linkX - 14;
    link.y = baseline(row) - FONT_SIZE;
    link.width = linkEnd - linkX + 28;
    link.height = FONT_SIZE + 30;
    row += 2;

    // A p.s. squeezed in later in a different pen, a little smaller and on a slant.
    ctx.save();
    ctx.translate(WRITE_X + 10, baseline(row) + 6);
    ctx.rotate(-0.02);
    ctx.font = `600 ${FONT_SIZE - 5}px ${HAND_FONT}`;
    handLine(ctx, rng, POSTSCRIPT.split(' '), 0, 0, [150, 40, 46]);
    ctx.restore();

    texture.needsUpdate = true;
  };

  const texture = canvasTexture(canvas);
  draw(false);
  return { texture, draw, link };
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
