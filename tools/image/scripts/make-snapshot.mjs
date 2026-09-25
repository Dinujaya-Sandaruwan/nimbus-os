#!/usr/bin/env node
// Boot the freshly built image headlessly and save a v86 state snapshot.
//
// Usage: node make-snapshot.mjs <image-dir>
//
// <image-dir> must contain bios/, bzImage, rootfs.json and rootfs/. The
// snapshot is written to <image-dir>/state.bin.zst. Starting the desktop
// from this snapshot skips the kernel boot entirely: the browser restores
// the machine exactly as it was when the guest agent first became ready.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';

import { V86 } from 'v86';

import { bootOptions } from './vm-config.mjs';

const imageDir = process.argv[2];
if (!imageDir) {
  console.error('usage: make-snapshot.mjs <image-dir>');
  process.exit(1);
}

const TIMEOUT_MS = 5 * 60 * 1000;
const log = (message) => console.log(`\x1b[1;36m[snapshot]\x1b[0m ${message}`);

const manifest = JSON.parse(await readFile(join(imageDir, 'manifest.json'), 'utf8'));
const emulator = new V86({
  ...bootOptions(manifest),
  wasm_path: new URL(import.meta.resolve('v86/build/v86.wasm')).pathname,
  bios: { url: join(imageDir, 'bios/seabios.bin') },
  vga_bios: { url: join(imageDir, 'bios/vgabios.bin') },
  bzimage: { url: join(imageDir, 'bzImage') },
  filesystem: { baseurl: join(imageDir, 'rootfs/'), basefs: join(imageDir, 'rootfs.json') },
  autostart: true,
});

const started = Date.now();
const timer = setTimeout(() => {
  console.error('timed out waiting for the guest agent');
  process.exit(1);
}, TIMEOUT_MS);

const encoder = new TextEncoder();
const send = (line) => emulator.serial_send_bytes(1, encoder.encode(`${line}\n`));
const b64 = (text) => Buffer.from(text).toString('base64');

let console0 = '';
emulator.add_listener('serial0-output-byte', (byte) => {
  const char = String.fromCharCode(byte);
  if (char === '\n') {
    if (console0.startsWith('nimbus-boot:')) log(console0.slice(13));
    console0 = '';
  } else {
    console0 += char;
  }
});

let line = '';
let phase = 'booting';
emulator.add_listener('serial1-output-byte', (byte) => {
  const char = String.fromCharCode(byte);
  if (char !== '\n') {
    line += char;
    return;
  }
  const [kind, id] = line.trim().split(' ');
  line = '';
  if (kind === 'ready' && phase === 'booting') {
    phase = 'settling';
    log(`guest agent ready after ${((Date.now() - started) / 1000).toFixed(1)}s`);
    // Flush and drop caches so the snapshot does not carry stale pages.
    send(`exec snapshot root ${b64('/')} ${b64('sync; echo 3 > /proc/sys/vm/drop_caches')}`);
  } else if (kind === 'exit' && id === 'snapshot' && phase === 'settling') {
    phase = 'saving';
    // Give background daemons a moment to go idle before freezing the machine.
    setTimeout(() => void save(), 2000);
  }
});

async function save() {
  emulator.stop();
  const state = new Uint8Array(await emulator.save_state());
  const compressed = zstdCompressSync(state, {
    params: { [constants.ZSTD_c_compressionLevel]: 19 },
  });
  const target = join(imageDir, 'state.bin.zst');
  await writeFile(target, compressed);
  const mib = (n) => `${(n / 1024 / 1024).toFixed(1)} MiB`;
  log(`wrote ${target} (${mib(state.length)} → ${mib(compressed.length)})`);
  clearTimeout(timer);
  emulator.destroy();
  process.exit(0);
}
