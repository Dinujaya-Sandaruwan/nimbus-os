#!/usr/bin/env node
// Generates the built-in wallpapers.
//
// Each wallpaper has two layers drawn in a 1920×1080 coordinate space:
//   - "soft": blurred colour fields, rasterised at quarter resolution and
//     upscaled (blurry gradients upscale without visible loss, and blurring
//     at full size would take minutes),
//   - "crisp": stars, horizons and other sharp details, rasterised directly
//     at 3840×2160.
// A fine film grain is added on top to prevent colour banding on large
// displays. Output: src/assets/wallpapers/<id>.webp and <id>-thumb.webp.
//
// Usage: node scripts/generate-wallpapers.mjs [id...]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import sharp from 'sharp';

const W = 1920;
const H = 1080;
const SCALE = 2;
const OUT = new URL('../src/assets/wallpapers/', import.meta.url).pathname;

/** Deterministic pseudo random numbers so re-running gives identical files. */
function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const blob = (cx, cy, rx, ry, color, opacity = 1, rotate = 0) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}" opacity="${opacity}" transform="rotate(${rotate} ${cx} ${cy})"/>`;

const svg = (
  defs,
  body,
) => `<svg xmlns="http://www.w3.org/2000/svg" width="__W__" height="__H__" viewBox="0 0 ${W} ${H}">
  <defs>
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="90"/></filter>
    <filter id="mid" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="36"/></filter>
    <filter id="edge" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3"/></filter>
    ${defs}
  </defs>
  ${body}
</svg>`;

/** A smooth wave spanning the width, used for hills, dunes and ribbons. */
function wave(y, amplitude, phase, frequency, bottom = H + 40) {
  const points = [];
  for (let x = -40; x <= W + 40; x += 40) {
    const t = (x / W) * Math.PI * 2 * frequency + phase;
    points.push([x, y + Math.sin(t) * amplitude + Math.sin(t * 2.3 + phase) * amplitude * 0.35]);
  }
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    d += ` Q ${x0} ${y0} ${(x0 + x1) / 2} ${(y0 + y1) / 2}`;
  }
  return `${d} L ${W + 40} ${bottom} L -40 ${bottom} Z`;
}

function ribbon(y, amplitude, phase, frequency, thickness) {
  const top = [];
  const bottom = [];
  for (let x = -80; x <= W + 80; x += 30) {
    const t = (x / W) * Math.PI * 2 * frequency + phase;
    const c = y + Math.sin(t) * amplitude + Math.cos(t * 0.6) * amplitude * 0.5;
    const w = thickness * (0.55 + 0.45 * Math.sin(t * 1.3 + 1));
    top.push(`${x},${c - w}`);
    bottom.unshift(`${x},${c + w}`);
  }
  return `M ${top.join(' L ')} L ${bottom.join(' L ')} Z`;
}

function stars(seed, count, color = '#fff') {
  const rand = random(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const r = rand() * 1.3 + 0.3;
    out += `<circle cx="${(rand() * W).toFixed(1)}" cy="${(rand() * H * 0.75).toFixed(1)}" r="${r.toFixed(2)}" fill="${color}" opacity="${(rand() * 0.6 + 0.2).toFixed(2)}"/>`;
  }
  return out;
}

const DARK_HILLS = (fill1, fill2) =>
  `<path d="${wave(930, 26, 1.2, 1.6)}" fill="${fill1}" filter="url(#edge)"/><path d="${wave(985, 18, 3.1, 2.4)}" fill="${fill2}"/>`;

const wallpapers = {
  aurora: {
    name: 'Aurora',
    tone: 'dark',
    grain: 7,
    soft: svg(
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#040614"/><stop offset="0.6" stop-color="#0a1233"/><stop offset="1" stop-color="#101a3f"/>
      </linearGradient>
      <linearGradient id="r1" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#22d3ee"/><stop offset="0.5" stop-color="#34d399"/><stop offset="1" stop-color="#a78bfa"/>
      </linearGradient>
      <linearGradient id="r2" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#8b5cf6"/><stop offset="0.6" stop-color="#ec4899"/><stop offset="1" stop-color="#22d3ee"/>
      </linearGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
      <g filter="url(#soft)" opacity="0.95">
        <path d="${ribbon(420, 120, 0.4, 0.9, 120)}" fill="url(#r1)"/>
        <path d="${ribbon(560, 90, 2.2, 1.1, 80)}" fill="url(#r2)" opacity="0.8"/>
      </g>
      <g filter="url(#mid)" opacity="0.55"><path d="${ribbon(440, 120, 0.4, 0.9, 35)}" fill="#a7f3d0"/></g>`,
    ),
    crisp: svg('', `${stars(7, 260)}${DARK_HILLS('#050817', '#02030b')}`),
  },
  horizon: {
    name: 'Horizon',
    tone: 'light',
    grain: 5,
    soft: svg(
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#c7d2fe"/><stop offset="0.45" stop-color="#fbcfe8"/><stop offset="0.8" stop-color="#fed7aa"/><stop offset="1" stop-color="#fde68a"/>
      </linearGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
      <g filter="url(#soft)">
        ${blob(1320, 690, 260, 220, '#fff7ed', 0.95)}
        ${blob(1320, 700, 520, 300, '#fdba74', 0.45)}
        ${blob(380, 220, 480, 240, '#e0e7ff', 0.8)}
      </g>`,
    ),
    crisp: svg(
      '',
      `<path d="${wave(700, 40, 0.3, 1.1)}" fill="#f9a8d4" opacity="0.85" filter="url(#edge)"/>
      <path d="${wave(790, 46, 2.1, 1.3)}" fill="#e879f9" opacity="0.75" filter="url(#edge)"/>
      <path d="${wave(880, 38, 4.0, 1.5)}" fill="#a855f7" opacity="0.8" filter="url(#edge)"/>
      <path d="${wave(975, 30, 5.5, 1.8)}" fill="#6d28d9" opacity="0.9"/>`,
    ),
  },
  nebula: {
    name: 'Nebula',
    tone: 'dark',
    grain: 8,
    soft: svg(
      '',
      `<rect width="${W}" height="${H}" fill="#0b0518"/>
      <g filter="url(#soft)">
        ${blob(520, 420, 520, 300, '#7c3aed', 0.85, -18)}
        ${blob(1260, 560, 560, 320, '#db2777', 0.7, 12)}
        ${blob(1540, 260, 320, 220, '#2563eb', 0.75)}
        ${blob(860, 760, 420, 200, '#f97316', 0.45, -8)}
        ${blob(300, 900, 380, 220, '#0ea5e9', 0.45)}
      </g>
      <g filter="url(#mid)">
        ${blob(900, 470, 220, 90, '#f0abfc', 0.55, -20)}
        ${blob(1290, 520, 160, 70, '#fda4af', 0.5, 15)}
      </g>`,
    ),
    crisp: svg('', stars(11, 320, '#f5f3ff')),
  },
  lagoon: {
    name: 'Lagoon',
    tone: 'light',
    grain: 5,
    soft: svg(
      '',
      `<rect width="${W}" height="${H}" fill="#e0f2fe"/>
      <g filter="url(#soft)">
        ${blob(300, 180, 520, 360, '#a5f3fc', 0.95)}
        ${blob(1500, 260, 560, 380, '#93c5fd', 0.9)}
        ${blob(1000, 820, 700, 360, '#6ee7b7', 0.75)}
        ${blob(260, 900, 420, 300, '#38bdf8', 0.7)}
        ${blob(1700, 900, 380, 300, '#818cf8', 0.6)}
      </g>
      <g filter="url(#mid)" opacity="0.7"><path d="${ribbon(560, 110, 1.4, 0.8, 40)}" fill="#ffffff"/></g>`,
    ),
  },
  ember: {
    name: 'Ember',
    tone: 'dark',
    grain: 8,
    soft: svg(
      '',
      `<rect width="${W}" height="${H}" fill="#0f0503"/>
      <g filter="url(#soft)">
        ${blob(1400, 820, 700, 360, '#ea580c', 0.75)}
        ${blob(600, 900, 520, 280, '#b91c1c', 0.8)}
        ${blob(1050, 600, 380, 220, '#f59e0b', 0.55)}
        ${blob(300, 200, 420, 260, '#7c2d12', 0.6)}
      </g>
      <g filter="url(#mid)" opacity="0.6"><path d="${ribbon(640, 140, 2.8, 0.7, 30)}" fill="#fdba74"/></g>`,
    ),
  },
  dunes: {
    name: 'Dunes',
    tone: 'light',
    grain: 6,
    soft: svg(
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#bae6fd"/><stop offset="0.7" stop-color="#fef3c7"/>
      </linearGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
      <g filter="url(#soft)">${blob(1450, 330, 200, 200, '#ffffff', 0.9)}</g>`,
    ),
    crisp: svg(
      `<linearGradient id="d1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fcd34d"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
      <linearGradient id="d2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fb923c"/><stop offset="1" stop-color="#c2410c"/></linearGradient>
      <linearGradient id="d3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ea580c"/><stop offset="1" stop-color="#7c2d12"/></linearGradient>`,
      `<path d="${wave(640, 70, 0.5, 0.8)}" fill="url(#d1)" filter="url(#edge)"/>
      <path d="${wave(760, 90, 2.3, 0.9)}" fill="url(#d2)" filter="url(#edge)"/>
      <path d="${wave(900, 70, 4.1, 1.1)}" fill="url(#d3)"/>`,
    ),
  },
  midnight: {
    name: 'Midnight Dunes',
    tone: 'dark',
    grain: 7,
    soft: svg(
      `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#020617"/><stop offset="0.7" stop-color="#1e1b4b"/>
      </linearGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
      <g filter="url(#soft)">${blob(1450, 330, 240, 240, '#c7d2fe', 0.45)}</g>`,
    ),
    crisp: svg(
      `<linearGradient id="d1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4338ca"/><stop offset="1" stop-color="#1e1b4b"/></linearGradient>
      <linearGradient id="d2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#312e81"/><stop offset="1" stop-color="#0f0a2e"/></linearGradient>
      <linearGradient id="d3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="1" stop-color="#030014"/></linearGradient>`,
      `${stars(3, 380, '#e0e7ff')}
      <circle cx="1450" cy="330" r="70" fill="#eef2ff" filter="url(#edge)"/>
      <path d="${wave(640, 70, 0.5, 0.8)}" fill="url(#d1)" filter="url(#edge)"/>
      <path d="${wave(760, 90, 2.3, 0.9)}" fill="url(#d2)" filter="url(#edge)"/>
      <path d="${wave(900, 70, 4.1, 1.1)}" fill="url(#d3)"/>`,
    ),
  },
};

/** Monochrome grain as a raw RGBA overlay. */
function grainOverlay(width, height, strength, seed) {
  const rand = random(seed);
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    const v = rand() < 0.5 ? 0 : 255;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = Math.floor(rand() * strength);
  }
  return sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

const rasterise = (source, width, height) =>
  sharp(Buffer.from(source.replace('__W__', String(width)).replace('__H__', String(height))))
    .png()
    .toBuffer();

await mkdir(OUT, { recursive: true });
const selected = process.argv.slice(2);
const ids = selected.length ? selected : Object.keys(wallpapers);
const FULL_W = W * SCALE;
const FULL_H = H * SCALE;

for (const [index, id] of ids.entries()) {
  const wallpaper = wallpapers[id];
  if (!wallpaper) throw new Error(`Unknown wallpaper ${id}`);
  const started = Date.now();
  const soft = await sharp(await rasterise(wallpaper.soft, W / 2, H / 2))
    .resize(FULL_W, FULL_H, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
  const layers = [];
  if (wallpaper.crisp) layers.push({ input: await rasterise(wallpaper.crisp, FULL_W, FULL_H) });
  const base = await sharp(soft).composite(layers).png().toBuffer();
  const grain = await grainOverlay(FULL_W, FULL_H, wallpaper.grain, 1000 + index);
  const full = await sharp(base)
    .composite([{ input: grain, blend: 'over' }])
    .webp({ quality: 88, smartSubsample: true, effort: 5 })
    .toFile(join(OUT, `${id}.webp`));
  await sharp(base)
    .resize(480, 270)
    .webp({ quality: 82 })
    .toFile(join(OUT, `${id}-thumb.webp`));
  console.log(
    `${wallpaper.name}: ${(full.size / 1024).toFixed(0)} KiB in ${((Date.now() - started) / 1000).toFixed(1)}s`,
  );
}
