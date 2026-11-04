#!/usr/bin/env node
// Packs the owner's songs into a tree the desktop merges into ~/Music
// (system/vm/worker/merge-tree.ts). docs/deploy.md says where it may go.
//
// Usage: pnpm image:music [--from=<folder>]... [--out=<folder>] [--dry-run]
//
// Takes every song in apps/web/.music-pack/work/ and in each --from folder, however deep.
// work/names.json can give a song its proper name: { "file name without .mp3": "Artist - Title" }.
// Those folders are only ever read. A song is stored as itself, under its hash, and is
// cloned rather than copied where the disk can: the server sends parts of it on request,
// so a long mix never sits in memory.
import { createHash } from 'node:crypto';
import { createReadStream, constants as fsConstants, existsSync } from 'node:fs';
import { copyFile, lstat, mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { AUDIO_FILE, chooseSongs } from './music.mjs';
import { OWNER_ID, packIndex, S_IFREG, writeIndex } from './pack-common.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const webApp = resolve(here, '..', '..', '..', 'apps', 'web');

const options = (name) =>
  process.argv
    .filter((arg) => arg.startsWith(`--${name}=`))
    .map((arg) => arg.slice(name.length + 3));
const dryRun = process.argv.includes('--dry-run');
const outDir = resolve(options('out')[0] ?? join(webApp, '.music-pack'));
const workDir = join(outDir, 'work');
const folders = [workDir, ...options('from').map((folder) => resolve(folder))];
const BLOB_PREFIX = '../music/';
const STORED_SONG = /^[0-9a-f]{24}\.[a-z0-9]+$/;

const inside = (parent, path) => {
  const way = relative(parent, path);
  return way === '' || (!way.startsWith('..') && !way.startsWith('/'));
};

// Everything in public/ gets published with every build, whoever it is for.
if (inside(join(webApp, 'public'), outDir)) {
  console.error('The pack must stay out of apps/web/public, which every build publishes.');
  process.exit(1);
}
for (const folder of folders.slice(1)) {
  if (!existsSync(folder)) {
    console.error(`There is no folder ${folder}`);
    process.exit(1);
  }
  if (inside(folder, outDir)) {
    console.error('The source folders are read-only: put the pack elsewhere.');
    process.exit(1);
  }
}

async function hashOf(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex').slice(0, 24);
}

async function songsIn(folder) {
  if (!existsSync(folder)) return [];
  const entries = await readdir(folder, { withFileTypes: true });
  const songs = [];
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.name.startsWith('.')) continue;
    const path = join(folder, entry.name);
    if (entry.isDirectory()) songs.push(...(await songsIn(path)));
    else if (entry.isFile() && AUDIO_FILE.test(entry.name)) songs.push(path);
  }
  return songs;
}

const files = [];
for (const folder of folders) {
  for (const path of await songsIn(folder)) {
    files.push({ path, name: path.slice(path.lastIndexOf('/') + 1), hash: await hashOf(path) });
  }
}
// Proper names for songs whose files have lost them, kept beside the songs and out of git.
const namesFile = join(workDir, 'names.json');
const names = existsSync(namesFile) ? JSON.parse(await readFile(namesFile, 'utf8')) : {};
const songs = chooseSongs(files, names);
if (songs.length === 0) {
  console.error(`No songs found in ${folders.join(', ')}`);
  process.exit(1);
}

if (!dryRun) await mkdir(outDir, { recursive: true });
let bytes = 0;
const fsroot = [];
const kept = new Set();
for (const song of songs) {
  const { size, mtimeMs } = await lstat(song.path);
  const stored = `${song.hash}${extname(song.name).toLowerCase()}`;
  kept.add(stored);
  if (!dryRun && !existsSync(join(outDir, stored))) {
    await copyFile(song.path, join(outDir, stored), fsConstants.COPYFILE_FICLONE);
  }
  fsroot.push([
    song.name,
    size,
    Math.floor(mtimeMs / 1000),
    S_IFREG | 0o644,
    OWNER_ID,
    OWNER_ID,
    `${BLOB_PREFIX}${stored}`,
  ]);
  bytes += size;
}
fsroot.sort((a, b) => (a[0] < b[0] ? -1 : 1));

const packed = packIndex(fsroot, bytes);
if (!dryRun) {
  // A song taken out of the folders would otherwise still be shipped.
  for (const name of await readdir(outDir)) {
    if (STORED_SONG.test(name) && !kept.has(name)) await rm(join(outDir, name));
  }
  await writeIndex(outDir, packed);
}

console.log(
  `${songs.length} songs, ${(bytes / 1e6).toFixed(0)} MB; ` +
    `${files.length - songs.length} saved twice; version ${packed.version}`,
);
for (const song of songs) console.log(`  ${song.name}`);
