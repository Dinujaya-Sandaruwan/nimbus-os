import { type Texture } from 'three';

import { canvasTexture, createCanvas, paintField } from '@/intro/shared/textures/canvas';
import { createRng, fbm } from '@/intro/shared/textures/noise';
import { HAND_FONT } from '@/intro/shared/textures/stickyNote';

const SANS = '"Inter Variable", sans-serif';
const MONO = '"JetBrains Mono Variable", monospace';

/** Office paper, a touch off-white, with faint fibre so it isn't a flat fill. */
function paper(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seed: number,
  tint = [244, 241, 233],
) {
  const size = 128;
  const field = fbm(size, { cellsX: 16, octaves: 3, seed });
  const fibre = createCanvas(size).ctx;
  paintField(
    fibre,
    field,
    size,
    tint.map((c) => c - 10) as [number, number, number],
    tint as [number, number, number],
  );
  ctx.drawImage(fibre.canvas, 0, 0, width, height);
}

/** A keycap: a rounded grey outline with the key's glyphs in it. Returns its right edge. */
function keycap(ctx: CanvasRenderingContext2D, label: string, x: number, y: number): number {
  ctx.font = `600 22px ${SANS}`;
  const w = Math.max(34, ctx.measureText(label).width + 18);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#9aa0ab';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y - 26, w, 34, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a2e37';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y - 2);
  ctx.textAlign = 'left';
  return x + w;
}

/** A printed VS Code shortcut sheet, with one line highlighted and a scrawl beside it. */
export function cheatSheetTexture(): Texture {
  const width = 480;
  const height = 660;
  const { canvas, ctx } = createCanvas(width, height);
  paper(ctx, width, height, 301);

  ctx.fillStyle = '#1f6fc5';
  // A white margin above the band leaves the pushpin room to go in without hiding the title.
  ctx.fillRect(0, 36, width, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${SANS}`;
  ctx.fillText('VS Code', 32, 88);
  ctx.font = `500 22px ${SANS}`;
  ctx.fillText('keyboard shortcuts · macOS', 182, 87);

  const rows: [string[], string][] = [
    [['⌘', 'P'], 'Quick open file'],
    [['⌘', '⇧', 'P'], 'Command palette'],
    [['⌘', 'D'], 'Select next match'],
    [['⌥', '↑'], 'Move line up'],
    [['⌘', '/'], 'Toggle comment'],
    [['F2'], 'Rename symbol'],
    [['F12'], 'Go to definition'],
    [['⌃', '`'], 'Toggle terminal'],
    [['⌘', 'B'], 'Toggle sidebar'],
    [['⌘', 'K', 'Z'], 'Zen mode'],
  ];
  rows.forEach(([keys, action], index) => {
    const y = 176 + index * 48;
    if (index === 2) {
      // Highlighter swipe over the one that gets used most.
      ctx.fillStyle = 'rgba(255, 232, 64, 0.55)';
      ctx.beginPath();
      ctx.roundRect(22, y - 34, width - 60, 44, 10);
      ctx.fill();
    }
    let x = 32;
    for (const key of keys) x = keycap(ctx, key, x, y) + 6;
    ctx.fillStyle = '#2a2e37';
    ctx.font = `500 23px ${SANS}`;
    ctx.fillText(action, 196, y - 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(28, y + 14);
    ctx.lineTo(width - 28, y + 14);
    ctx.stroke();
  });

  ctx.save();
  ctx.translate(250, 644);
  ctx.rotate(-0.05);
  ctx.fillStyle = '#c0392b';
  ctx.font = `700 34px ${HAND_FONT}`;
  ctx.fillText('learn the ⌘D one!!', 0, 0);
  ctx.restore();
  return canvasTexture(canvas);
}

/** A strip from a receipt printer: the project's own `git log --oneline`. */
export function gitLogTexture(): Texture {
  const width = 256;
  const height = 720;
  const { canvas, ctx } = createCanvas(width, height);
  paper(ctx, width, height, 302, [246, 245, 240]);
  const rng = createRng(303);

  // Thermal print fades unevenly along the roll.
  const ink = () => `rgba(30, 30, 34, ${0.72 + rng() * 0.22})`;
  ctx.fillStyle = ink();
  ctx.font = `700 19px ${MONO}`;
  ctx.fillText('$ git log --oneline', 18, 70);
  ctx.font = `500 14px ${MONO}`;
  const commits: [string, string][] = [
    ['5b77f3b', 'Style: stitch the'],
    ['', '  headband caps'],
    ['93a8b89', 'Style: brushed can'],
    ['', '  lids'],
    ['9af174f', 'Update: hang the'],
    ['', '  pencil sketch'],
    ['a41c0de', 'Bugfix: stop fan'],
    ['', '  flicker'],
    ['77e2b19', 'Update: boot Linux'],
    ['', '  in the browser'],
    ['3f09d2a', 'Bugfix: works on'],
    ['', '  my machine'],
    ['c0ffee1', 'Chore: more coffee'],
    ['e3b0c44', 'Update: first'],
    ['', '  window manager'],
    ['b16b00b', 'Refactor: split'],
    ['', '  intro features'],
    ['1a2b3c4', 'Update: hello world'],
  ];
  commits.forEach(([hash, message], index) => {
    const y = 110 + index * 32;
    ctx.fillStyle = ink();
    if (hash) ctx.fillText(hash, 18, y);
    ctx.fillText(message, 86, y);
  });
  ctx.fillStyle = ink();
  ctx.fillText('(END)', 18, 110 + commits.length * 32 + 6);

  // Torn bottom edge: the paper simply isn't there.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width; x += 10) ctx.lineTo(x, height - 6 - rng() * 12);
  ctx.lineTo(width, height);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  return canvasTexture(canvas);
}

/** A wobbly pen box with a label, for the hand-drawn architecture sketch. */
function sketchBox(
  ctx: CanvasRenderingContext2D,
  rng: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
): void {
  const j = () => (rng() - 0.5) * 5;
  ctx.beginPath();
  ctx.moveTo(x + j(), y + j());
  ctx.lineTo(x + w + j(), y + j());
  ctx.lineTo(x + w + j(), y + h + j());
  ctx.lineTo(x + j(), y + h + j());
  ctx.closePath();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 11);
  ctx.textAlign = 'left';
}

function sketchArrow(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 - 8, x1, y1);
  const angle = Math.atan2(y1 - y0, x1 - x0);
  ctx.moveTo(x1 - Math.cos(angle - 0.5) * 14, y1 - Math.sin(angle - 0.5) * 14);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x1 - Math.cos(angle + 0.5) * 14, y1 - Math.sin(angle + 0.5) * 14);
  ctx.stroke();
}

/** An index card with the system's architecture sketched on it in pen. */
export function indexCardTexture(): Texture {
  const width = 600;
  const height = 370;
  const { canvas, ctx } = createCanvas(width, height);
  paper(ctx, width, height, 304, [250, 249, 244]);
  // Index card rules: a red head line and pale blue lines under it.
  ctx.strokeStyle = 'rgba(210, 80, 80, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 70);
  ctx.lineTo(width, 70);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(100, 140, 205, 0.3)';
  ctx.lineWidth = 1.4;
  for (let y = 112; y < height; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const rng = createRng(305);
  ctx.strokeStyle = '#20295a';
  ctx.fillStyle = '#20295a';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.font = `700 40px ${HAND_FONT}`;
  ctx.fillText('how nimbus boots', 24, 54);
  ctx.font = `600 32px ${HAND_FONT}`;
  sketchBox(ctx, rng, 24, 104, 150, 70, 'browser');
  sketchBox(ctx, rng, 226, 104, 140, 70, 'v86');
  sketchBox(ctx, rng, 420, 104, 150, 70, 'Linux');
  sketchArrow(ctx, 178, 140, 220, 140);
  sketchArrow(ctx, 370, 140, 414, 140);
  sketchBox(ctx, rng, 330, 252, 240, 70, 'Nimbus desktop');
  sketchArrow(ctx, 495, 180, 470, 246);
  ctx.font = `600 28px ${HAND_FONT}`;
  ctx.fillText('WASM x86 emulator', 186, 214);
  ctx.save();
  ctx.translate(36, 286);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#c0392b';
  ctx.font = `700 32px ${HAND_FONT}`;
  // Snapshot (5 MB) + v86.wasm (2 MB) + BIOS and file index; the 120 MB root fs streams in per file.
  ctx.fillText('~8 MB to boot,', 0, 0);
  ctx.fillText('the rest on demand', 0, 36);
  ctx.restore();
  return canvasTexture(canvas);
}

/** A printout of a GitHub contribution graph: a year of green squares. */
export function contributionGraphTexture(): Texture {
  const width = 640;
  const height = 230;
  const { canvas, ctx } = createCanvas(width, height);
  paper(ctx, width, height, 306, [248, 247, 243]);
  const rng = createRng(307);
  ctx.fillStyle = '#24292f';
  ctx.font = `600 22px ${SANS}`;
  ctx.fillText('1,284 contributions in the last year', 22, 38);

  const greens = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
  const cell = 10.5;
  const gap = 1.6;
  const left = 22;
  const top = 60;
  for (let week = 0; week < 52; week++) {
    // Busier towards the right: the project picking up speed.
    const busy = 0.25 + (week / 52) * 0.55;
    for (let day = 0; day < 7; day++) {
      const weekend = day === 0 || day === 6;
      const r = rng() * (weekend ? 0.7 : 1) + busy * 0.6 - 0.25;
      const level = r < 0.25 ? 0 : r < 0.5 ? 1 : r < 0.7 ? 2 : r < 0.85 ? 3 : 4;
      ctx.fillStyle = greens[level] ?? greens[0] ?? '#ebedf0';
      ctx.beginPath();
      ctx.roundRect(left + week * (cell + gap), top + day * (cell + gap), cell, cell, 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#57606a';
  ctx.font = `500 15px ${SANS}`;
  ['Dec', 'Feb', 'Apr', 'Jun', 'Aug', 'Oct'].forEach((month, index) => {
    ctx.fillText(month, left + index * 9 * (cell + gap), top + 7 * (cell + gap) + 22);
  });
  ctx.save();
  ctx.translate(430, 212);
  ctx.rotate(-0.04);
  ctx.fillStyle = '#c0392b';
  ctx.font = `700 30px ${HAND_FONT}`;
  ctx.fillText("don't break it", 0, 0);
  ctx.restore();
  return canvasTexture(canvas);
}

/** A die-cut vinyl sticker: "works on my machine", with a tick. Transparent outside the circle. */
export function stickerTexture(): Texture {
  const size = 320;
  const { canvas, ctx } = createCanvas(size);
  const c = size / 2;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(c, c, c - 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d3f8f';
  ctx.beginPath();
  ctx.arc(c, c, c - 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(c, c, c - 34, 0, Math.PI * 2);
  ctx.fill();

  // A big green tick in the middle.
  ctx.strokeStyle = '#2da44e';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(c - 48, c + 4);
  ctx.lineTo(c - 14, c + 38);
  ctx.lineTo(c + 54, c - 34);
  ctx.stroke();

  ctx.fillStyle = '#1d3f8f';
  ctx.textAlign = 'center';
  ctx.font = `800 32px ${SANS}`;
  ctx.fillText('WORKS ON', c, c - 58);
  // Kept narrow enough to sit inside the ring where the circle curves in.
  ctx.font = `800 26px ${SANS}`;
  ctx.fillText('MY MACHINE', c, c + 86);
  return canvasTexture(canvas);
}

/** A polaroid of the rubber duck that sits by the monitor, the debugging partner. */
export function duckPolaroidTexture(): Texture {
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
  // A dim desk under a monitor's blue glow.
  const wall = ctx.createLinearGradient(0, py, 0, py + ph * 0.62);
  wall.addColorStop(0, '#1d2638');
  wall.addColorStop(1, '#3b4a66');
  ctx.fillStyle = wall;
  ctx.fillRect(px, py, pw, ph);
  const desk = ctx.createLinearGradient(0, py + ph * 0.62, 0, py + ph);
  desk.addColorStop(0, '#6b4a30');
  desk.addColorStop(1, '#3d2a1b');
  ctx.fillStyle = desk;
  ctx.fillRect(px, py + ph * 0.62, pw, ph * 0.38);

  // The duck: body, head, beak, eye, and a soft shadow under it.
  const cx = px + pw * 0.5;
  const base = py + ph * 0.8;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, base + 8, 80, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  const yellow = ctx.createRadialGradient(cx - 30, base - 70, 10, cx, base - 40, 110);
  yellow.addColorStop(0, '#ffe766');
  yellow.addColorStop(1, '#e8a90c');
  ctx.fillStyle = yellow;
  ctx.beginPath();
  ctx.ellipse(cx + 6, base - 34, 78, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 70, base - 50);
  ctx.quadraticCurveTo(cx + 104, base - 86, cx + 84, base - 30);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - 30, base - 102, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f07c1a';
  ctx.beginPath();
  ctx.ellipse(cx - 78, base - 92, 24, 10, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16181d';
  ctx.beginPath();
  ctx.arc(cx - 42, base - 112, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 44, base - 114, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const sheen = ctx.createLinearGradient(px, py, px + pw, py + ph);
  sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(px, py, pw, ph);

  ctx.fillStyle = '#2a2d3a';
  ctx.font = `600 38px ${HAND_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('senior engineer', width / 2, 330);
  return canvasTexture(canvas);
}

/** A Big-O cheat sheet on graph paper: the growth curves sketched in coloured pen. */
export function bigOTexture(): Texture {
  const width = 520;
  const height = 400;
  const { canvas, ctx } = createCanvas(width, height);
  paper(ctx, width, height, 308, [250, 250, 246]);
  ctx.strokeStyle = 'rgba(90, 150, 200, 0.22)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const rng = createRng(309);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#20295a';
  ctx.font = `700 42px ${HAND_FONT}`;
  ctx.fillText('Big-O', 30, 64);
  ctx.font = `600 24px ${HAND_FONT}`;
  ctx.fillText('n →', 440, 380);
  ctx.save();
  ctx.translate(30, 210);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('ops', 0, 0);
  ctx.restore();

  // Axes, drawn by hand.
  const ox = 60;
  const oy = 350;
  ctx.strokeStyle = '#20295a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ox, 90);
  ctx.lineTo(ox + (rng() - 0.5) * 3, oy);
  ctx.lineTo(490, oy + (rng() - 0.5) * 3);
  ctx.stroke();

  // Every curve ends at the same n, so the labels stack down the right edge.
  const span = 330;
  const log9 = Math.log2(9);
  const curves: [string, string, (t: number) => number][] = [
    ['O(n²)', '#c0392b', (t) => t * t],
    ['O(n log n)', '#d9822b', (t) => ((t * Math.log2(1 + t * 8)) / log9) * 0.75],
    ['O(n)', '#2b8a3e', (t) => t * 0.5],
    ['O(log n)', '#1f6fc5', (t) => (Math.log2(1 + t * 8) / log9) * 0.27],
    ['O(1)', '#6b4fa3', () => 0.08],
  ];
  ctx.lineWidth = 3.5;
  ctx.font = `700 26px ${HAND_FONT}`;
  curves.forEach(([label, colour, f]) => {
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.beginPath();
    let endY = oy;
    for (let step = 0; step <= 50; step++) {
      const t = step / 50;
      const x = ox + 4 + t * span;
      endY = oy - 4 - f(t) * 250 + (rng() - 0.5) * 1.6;
      if (step === 0) ctx.moveTo(x, endY);
      else ctx.lineTo(x, endY);
    }
    ctx.stroke();
    ctx.fillText(label, ox + span + 14, endY + 8);
  });

  ctx.save();
  ctx.translate(96, 118);
  ctx.rotate(-0.06);
  ctx.fillStyle = '#c0392b';
  ctx.font = `700 28px ${HAND_FONT}`;
  ctx.fillText('nested loops = slow', 0, 0);
  ctx.restore();
  return canvasTexture(canvas);
}
