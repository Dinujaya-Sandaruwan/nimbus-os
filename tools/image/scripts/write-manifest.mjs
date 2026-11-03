#!/usr/bin/env node
// Describe a built image so the web client knows how to boot it.
//
// Usage: node write-manifest.mjs <image-dir> [--with-state]
//
// With --with-state the boot snapshot (state.bin.zst) is listed as well, so
// the client restores it instead of booting the kernel.
import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { vmOptions } from './vm-config.mjs';

const imageDir = process.argv[2];
if (!imageDir) {
  console.error('usage: write-manifest.mjs <image-dir>');
  process.exit(1);
}

const env = process.env;
const size = async (file) => (await stat(join(imageDir, file))).size;
const release = await readFile(join(imageDir, 'alpine-release'), 'utf8').catch(() => 'unknown');

const manifest = {
  format: 1,
  builtAt: new Date().toISOString(),
  alpine: release.trim(),
  kernel: env.KERNEL_VERSION ?? '6.12',
  user: env.DEFAULT_USER ?? 'dinujaya',
  v86: vmOptions({ memoryMiB: Number(env.MEMORY_MIB ?? 256) }),
  files: {
    bzImage: { url: 'bzImage', size: await size('bzImage') },
    rootfs: { url: 'rootfs.json', size: await size('rootfs.json'), base: 'rootfs/' },
  },
};

if (process.argv.includes('--with-state')) {
  manifest.files.state = { url: 'state.bin.zst', size: await size('state.bin.zst') };
}

await writeFile(join(imageDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\x1b[1;36m[manifest]\x1b[0m wrote ${join(imageDir, 'manifest.json')}`);
