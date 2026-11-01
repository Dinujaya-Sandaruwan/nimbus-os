import { type Texture } from 'three';

import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { HAND_FONT } from '@/intro/shared/textures/stickyNote';
import { createRng } from '@/intro/shared/textures/noise';

export interface BookSpec {
  title: string;
  color: string;
  ink: string;
  width: number;
  height: number;
  depth: number;
}

/** Book spine: title running bottom-to-top, a band or two, a publisher mark. */
export function spineTexture(book: BookSpec, seed: number): Texture {
  const width = 64;
  const height = 384;
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(seed);
  ctx.fillStyle = book.color;
  ctx.fillRect(0, 0, width, height);

  const wear = ctx.createLinearGradient(0, 0, width, 0);
  wear.addColorStop(0, 'rgba(0,0,0,0.35)');
  wear.addColorStop(0.2, 'rgba(255,255,255,0.06)');
  wear.addColorStop(0.8, 'rgba(0,0,0,0)');
  wear.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = book.ink;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(0, 26, width, 6);
  if (rng() > 0.4) ctx.fillRect(0, height - 60, width, 4);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(width / 2 + 2, height - 80);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `700 ${book.title.length > 14 ? 26 : 30}px "Inter Variable", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(book.title, 0, 0, height - 120);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(width / 2, height - 32, 9, 0, Math.PI * 2);
  ctx.fill();
  return canvasTexture(canvas);
}

/** Energy drink can wrap (a made-up brand). */
export function canTexture(base: string, accent: string, name: string): Texture {
  const width = 512;
  const height = 256;
  const { canvas, ctx } = createCanvas(width, height);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(0, 150);
  for (let x = 0; x <= width; x += 16) ctx.lineTo(x, 150 + Math.sin(x / 30) * 18);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.fill();
  ctx.font = '800 64px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  for (const x of [width * 0.25, width * 0.75]) ctx.fillText(name, x, 118);
  ctx.font = '600 20px "Inter Variable", sans-serif';
  ctx.fillText('ZERO SUGAR · 500ML', width * 0.25, 200);
  return canvasTexture(canvas);
}

/** The code on the printed page: the emulator's boot routine. */
const PRINTED_CODE = [
  "import { V86 } from 'v86';",
  "import { loadImage } from './images';",
  '',
  'export interface BootOptions {',
  '  memoryMb: number;',
  '  network: boolean;',
  '  onLine?: (line: string) => void;',
  '}',
  '',
  '/** Starts the machine and resolves once the shell prompt is up. */',
  'export async function boot(options: BootOptions) {',
  "  const image = await loadImage('alpine-3.20');",
  '  const machine = new V86({',
  '    wasm_path: WASM_URL,',
  '    memory_size: options.memoryMb * 1024 * 1024,',
  '    vga_memory_size: 8 * 1024 * 1024,',
  '    bios: { url: SEABIOS_URL },',
  '    vga_bios: { url: VGABIOS_URL },',
  '    hda: { buffer: image },',
  '    autostart: true,',
  '  });',
  '',
  '  let buffer = "";',
  "  machine.add_listener('serial0-output-byte', (byte) => {",
  '    const char = String.fromCharCode(byte);',
  "    if (char === '\\n') {",
  '      options.onLine?.(buffer);',
  '      buffer = "";',
  '    } else {',
  '      buffer += char;',
  '    }',
  '  });',
  '',
  '  await waitFor(machine, /login:/, 90_000);',
  "  machine.serial0_send('root\\n');",
  '  await waitFor(machine, /# $/, 20_000);',
  '  if (options.network) await startRelay(machine);',
  '  return machine;',
  '}',
  '',
  'function waitFor(machine: V86, prompt: RegExp, timeout: number) {',
  '  return new Promise<void>((resolve, reject) => {',
  '    const timer = setTimeout(',
  "      () => reject(new Error('boot timed out')),",
  '      timeout,',
  '    );',
  '    const seen: string[] = [];',
  "    machine.add_listener('serial0-output-byte', (byte) => {",
  '      seen.push(String.fromCharCode(byte));',
  "      if (prompt.test(seen.join(''))) {",
  '        clearTimeout(timer);',
  '        resolve();',
  '      }',
  '    });',
  '  });',
  '}',
];

/**
 * An A4 sheet of laser-printed code: header and line numbers, slightly
 * uneven toner, a pen ring round the buggy line and a scribbled note.
 */
export function printoutTexture(): Texture {
  const width = 1024;
  const height = Math.round(width * 1.414);
  const { canvas, ctx } = createCanvas(width, height);
  const rng = createRng(8);
  ctx.fillStyle = '#e9e7e1';
  ctx.fillRect(0, 0, width, height);
  // Paper fibre: faint mottling.
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = `rgba(120, 112, 100, ${rng() * 0.05})`;
    ctx.fillRect(rng() * width, rng() * height, 1 + rng() * 3, 1 + rng() * 3);
  }
  const margin = 96;
  const mono = '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';
  // Running header, as printed from the editor.
  ctx.fillStyle = '#4a4a4e';
  ctx.font = `500 15px ${mono}`;
  ctx.fillText('src/machine/boot.ts', margin, 64);
  ctx.textAlign = 'right';
  ctx.fillText('Page 1 of 3', width - margin, 64);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9a9894';
  ctx.fillRect(margin, 76, width - margin * 2, 1);

  const lineHeight = 21.5;
  const top = 118;
  ctx.font = `400 15.5px ${mono}`;
  PRINTED_CODE.forEach((line, index) => {
    const y = top + index * lineHeight;
    ctx.fillStyle = '#8d8b87';
    ctx.textAlign = 'right';
    ctx.fillText(String(index + 1), margin + 22, y);
    ctx.textAlign = 'left';
    // Toner lays down a touch unevenly from line to line.
    const tone = 30 + Math.floor(rng() * 22);
    ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone + 4})`;
    ctx.fillText(line, margin + 44, y);
  });

  // Red ballpoint: a ring round the timeout and a note in the margin.
  const ringY = top + 33 * lineHeight - 5;
  ctx.strokeStyle = 'rgba(176, 32, 40, 0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(margin + 290, ringY, 272, 19, -0.02, 0.2, Math.PI * 2 + 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(margin + 560, ringY - 6);
  ctx.quadraticCurveTo(margin + 640, ringY - 60, margin + 690, ringY - 70);
  ctx.stroke();
  ctx.fillStyle = 'rgba(176, 32, 40, 0.9)';
  ctx.font = `700 46px ${HAND_FONT}`;
  ctx.fillText('why 90s??', margin + 600, ringY - 84);
  // A coffee ring from a mug put down on it.
  ctx.strokeStyle = 'rgba(112, 72, 36, 0.3)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(width - 230, height - 260, 92, 0.4, Math.PI * 1.7);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 82, 46, 0.08)';
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.arc(width - 232, height - 258, 90, 1.9, Math.PI * 2.2);
  ctx.stroke();
  // Where it was folded in half: a faint scuffed line across the middle.
  ctx.fillStyle = 'rgba(90, 84, 76, 0.1)';
  ctx.fillRect(0, height / 2 - 1, width, 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.fillRect(0, height / 2 + 1, width, 2);
  return canvasTexture(canvas);
}

/** Rubik's cube face: 3x3 stickers on black plastic. */
export function cubeFaceTexture(colors: string[]): Texture {
  const size = 128;
  const { canvas, ctx } = createCanvas(size);
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, size, size);
  const cell = size / 3;
  colors.forEach((color, index) => {
    const x = (index % 3) * cell;
    const y = Math.floor(index / 3) * cell;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x + 5, y + 5, cell - 10, cell - 10, 6);
    ctx.fill();
  });
  return canvasTexture(canvas);
}

/**
 * Roughness for handled glass `width` by `height` metres: an even `base`
 * with greasy fingerprints and a thumb's wipe or two of `smudge`, mapped
 * onto a cap whose uvs are its own coordinates in metres, centred; `prints`
 * sets how handled it looks.
 */
export function smudgeTexture(
  width: number,
  height: number,
  base: number,
  smudge: number,
  seed: number,
  prints = 7,
): Texture {
  const px = 4000;
  const { canvas, ctx } = createCanvas(Math.round(width * px), Math.round(height * px));
  const grey = (value: number, alpha: number) => {
    const v = Math.round(value * 255);
    return `rgba(${v}, ${v}, ${v}, ${alpha})`;
  };
  ctx.fillStyle = grey(base, 1);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const rng = createRng(seed);
  // Soft wipes where a thumb dragged across.
  for (let i = 0; i < prints - 2; i++) {
    const x = rng() * canvas.width;
    const y = rng() * canvas.height;
    const r = 40 + rng() * 60;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, grey(smudge, 0.5));
    g.addColorStop(1, grey(smudge, 0));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.8, 0.7);
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  // Fingerprints: little ovals of ridge lines, some only half pressed.
  ctx.lineWidth = 1.3;
  for (let i = 0; i < prints; i++) {
    const x = rng() * canvas.width;
    const y = rng() * canvas.height;
    const angle = rng() * Math.PI;
    const strength = 0.4 + rng() * 0.4;
    const start = rng() * Math.PI * 2;
    const sweep = Math.PI * (1.1 + rng() * 0.9);
    for (let ring = 2; ring < 15; ring++) {
      ctx.strokeStyle = grey(smudge, strength * (1 - ring / 17));
      ctx.beginPath();
      ctx.ellipse(x, y, ring * 2.6, ring * 3.3, angle, start, start + sweep);
      ctx.stroke();
    }
  }
  const texture = canvasTexture(canvas, { color: false });
  texture.repeat.set(1 / width, 1 / height);
  texture.offset.set(0.5, 0.5);
  return texture;
}
