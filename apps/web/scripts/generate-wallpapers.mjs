#!/usr/bin/env node
// Generates the built-in wallpapers with a per-pixel procedural renderer: no
// image input of any kind, and re-running gives byte-identical files. The scenes
// live in scripts/wallpapers/scenes and the shared renderer in scripts/wallpapers/core.
//
// Usage: node scripts/generate-wallpapers.mjs [id...] [--width N] [--ss N] [--out dir] [--png]
//   --width and --ss render a smaller preview, --png writes a PNG beside it
//   and --out sends the files elsewhere. The defaults write 4K to the assets.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import sharp from 'sharp';

import { renderScene } from './wallpapers/core/render.mjs';
import { SCENES } from './wallpapers/scenes/index.mjs';

const THUMB = { width: 640, height: 360 };
const DEFAULT_OUT = fileURLToPath(new URL('../src/assets/wallpapers/', import.meta.url));

/**
 * Lossy WebP halves the colour resolution, which leaves faint blotches and bands in a
 * smooth sky, so those scenes use near-lossless. Scenes full of texture hide it and
 * stay lossy and small. The photo preset at high effort is avoided: it smooths the film
 * grain away in patches.
 */
function fullEncoding(scene) {
  if (scene.nearLossless) return { nearLossless: true, quality: 40, effort: 6 };
  return { quality: scene.quality, smartSubsample: true, effort: 4 };
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    width: { type: 'string', default: '3840' },
    ss: { type: 'string' },
    out: { type: 'string', default: DEFAULT_OUT },
    png: { type: 'boolean', default: false },
  },
});

const W = Number(values.width);
const H = Math.round((W * 9) / 16);
const outDir = values.out;
await mkdir(outDir, { recursive: true });

const ids = positionals.length ? positionals : Object.keys(SCENES);
for (const id of ids) {
  const scene = SCENES[id];
  if (!scene) throw new Error(`Unknown wallpaper ${id}`);
  const started = Date.now();
  const ss = values.ss ? Number(values.ss) : (scene.ss ?? 2);
  const rgb = await renderScene(id, { W, H, ss });
  const rendered = Date.now();
  const image = () => sharp(Buffer.from(rgb.buffer), { raw: { width: W, height: H, channels: 3 } });
  const full = await image()
    .webp(fullEncoding(scene))
    .toFile(join(outDir, `${id}.webp`));
  await image()
    .resize(THUMB.width, THUMB.height, { kernel: 'lanczos3' })
    .sharpen({ sigma: 0.6, m1: 0.4, m2: 1.2 })
    .webp({ quality: 90, smartSubsample: true, effort: 6, preset: 'photo' })
    .toFile(join(outDir, `${id}-thumb.webp`));
  if (values.png) await image().png({ compressionLevel: 3 }).toFile(join(outDir, `${id}.png`));
  console.log(
    `${scene.name}: ${(full.size / 1048576).toFixed(2)} MiB, rendered in ${((rendered - started) / 1000).toFixed(1)}s, encoded in ${((Date.now() - rendered) / 1000).toFixed(1)}s`,
  );
}
