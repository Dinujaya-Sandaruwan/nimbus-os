#!/usr/bin/env node
// Packs the owner's films into a tree the desktop merges into ~/Videos
// (system/vm/worker/merge-tree.ts), with what a player wants beside each one: a poster,
// small pictures for the seek bar, chapters and subtitles. For this machine alone:
// docs/deploy.md says why.
//
// Usage: pnpm image:videos [--from=<folder>] [--out=<folder>] [--dry-run]
//
// The source folder is only ever read. A film is stored as itself, under its hash, and
// is cloned rather than copied where the disk can: the server sends parts of it on
// request, so nothing here ever holds a whole film in memory.
//
// apps/web/.videos-pack/work/ holds what can't be worked out from a film, none of which is
// needed (all git-ignored, like the rest of the pack):
//   <Title>.mkv      stands in for the source, say with its sound made playable
//   <Title>.en.srt   subtitles, by the language code; made by the scripts beside this one
//   <Title>.jpg      a poster, saved here once found
//   titles.json      better titles than the file name gives, { "Worked Out": "Better" }
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, constants as fsConstants, existsSync } from 'node:fs';
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { blobStore, OWNER_ID, packIndex, S_IFDIR, S_IFREG, writeIndex } from './pack-common.mjs';
import { COMPRESSED } from './project-filter.mjs';
import {
  chaptersFrom,
  cleanTitle,
  filmFacts,
  pictureBox,
  posterFrom,
  posterFromWikipedia,
  PREVIEW,
  previewSheets,
  splitTitle,
  VIDEO_FILE,
  wikipediaPages,
} from './videos.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const webApp = resolve(here, '..', '..', '..', 'apps', 'web');

const option = (name) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = process.argv.includes('--dry-run');
const from = resolve(option('from') ?? join(homedir(), 'Downloads', 'Videos'));
const outDir = resolve(option('out') ?? join(webApp, '.videos-pack'));
const workDir = join(outDir, 'work');
const BLOB_PREFIX = '../videos/';

const inside = (parent, path) => {
  const way = relative(parent, path);
  return way === '' || (!way.startsWith('..') && !way.startsWith('/'));
};

// Everything in public/ gets published, and these files must never be.
if (inside(join(webApp, 'public'), outDir)) {
  console.error('The pack must stay out of apps/web/public, which deployments publish.');
  process.exit(1);
}
if (inside(from, outDir)) {
  console.error('The source folder is read-only: put the pack elsewhere.');
  process.exit(1);
}

/** Runs a program and gives back what it printed, or throws with the end of its errors. */
function run(program, args) {
  return new Promise((done, fail) => {
    const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = [];
    let errors = '';
    child.stdout.on('data', (chunk) => out.push(chunk));
    child.stderr.on('data', (chunk) => {
      errors = (errors + chunk).slice(-2000);
    });
    child.on('error', fail);
    child.on('close', (code) =>
      code === 0
        ? done(Buffer.concat(out))
        : fail(new Error(`${program} exited with ${code}: ${errors}`)),
    );
  });
}

async function hashOf(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex').slice(0, 24);
}

async function probe(path) {
  const data = await run('ffprobe', [
    '-v',
    'error',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    '-show_chapters',
    path,
  ]);
  return JSON.parse(data.toString());
}

/** Where the picture sits in a film with black bars baked in, or null when it has none. */
async function barsOf(path, facts) {
  let log = '';
  for (const share of [0.1, 0.2, 0.35, 0.5, 0.65, 0.8]) {
    log += await new Promise((done, fail) => {
      const child = spawn(
        'ffmpeg',
        [
          '-v',
          'info',
          '-ss',
          String(Math.round(facts.duration * share)),
          '-i',
          path,
          '-frames:v',
          '4',
          '-an',
          '-sn',
          '-vf',
          // A share of full scale: 24 is an absolute level, and 10-bit black sits at 64 and so reads as picture.
          'cropdetect=0.094:2:0',
          '-f',
          'null',
          '-',
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
      let printed = '';
      child.stderr.on('data', (chunk) => {
        printed += chunk;
      });
      child.on('error', fail);
      child.on('close', () => done(printed));
    });
  }
  return pictureBox(log, facts.width, facts.height);
}

/** One still, from `at` seconds in, as a JPEG no wider than `width`, without any bars. */
function still(path, at, width, bars = null) {
  const crop = bars ? `crop=${bars.width}:${bars.height}:${bars.x}:${bars.y},` : '';
  return run('ffmpeg', [
    '-v',
    'error',
    '-ss',
    String(at),
    '-i',
    path,
    '-frames:v',
    '1',
    '-an',
    '-sn',
    '-vf',
    `${crop}scale=${width}:-2`,
    '-q:v',
    '3',
    '-f',
    'image2',
    '-c:v',
    'mjpeg',
    'pipe:1',
  ]);
}

/** Sheets of small pictures, read from key frames only so a long film takes minutes, not hours. */
async function previewSheetFiles(path) {
  const dir = await mkdtemp(join(tmpdir(), 'pepol-sheets-'));
  try {
    const { interval, cols, rows, width } = PREVIEW;
    await run('ffmpeg', [
      '-v',
      'error',
      '-skip_frame',
      'nokey',
      '-i',
      path,
      '-an',
      '-sn',
      '-vf',
      `fps=1/${interval},scale=${width}:-2,tile=${cols}x${rows}`,
      '-q:v',
      '5',
      join(dir, 'sheet-%03d.jpg'),
    ]);
    const names = (await readdir(dir)).sort();
    return await Promise.all(names.map((name) => readFile(join(dir, name))));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** A poster's address from iTunes, which has stopped finding some films. */
async function posterFromItunes(title) {
  const term = encodeURIComponent(splitTitle(title).name);
  const found = await fetch(`https://itunes.apple.com/search?term=${term}&entity=movie&limit=10`);
  const { results } = await found.json();
  return posterFrom(results, title);
}

/** A poster's address from the Wikipedia page about the film. */
async function posterFromWikipediaPages(title) {
  for (const page of wikipediaPages(title)) {
    const found = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(page)}`,
      { headers: { 'User-Agent': 'pepol-os-video-pack/1.0' } },
    );
    if (!found.ok) continue;
    const url = posterFromWikipedia(await found.json(), title);
    if (url) return url;
  }
  return null;
}

/** The film's poster from the work folder, iTunes or Wikipedia, or null. Only the title is sent. */
async function posterOf(title) {
  const saved = join(workDir, `${title}.jpg`);
  if (existsSync(saved)) return readFile(saved);
  const { name } = splitTitle(title);
  if (name === title) return null; // no year means a home video, not a film to look up
  try {
    const url =
      (await posterFromItunes(title).catch(() => null)) ?? (await posterFromWikipediaPages(title));
    if (!url) return null;
    const image = Buffer.from(await (await fetch(url)).arrayBuffer());
    if (!dryRun) await writeFile(saved, image);
    return image;
  } catch {
    return null;
  }
}

if (!dryRun) await mkdir(workDir, { recursive: true });
const betterTitles = JSON.parse(
  await readFile(join(workDir, 'titles.json'), 'utf8').catch(() => '{}'),
);
const blobs = blobStore({
  outDir,
  prefix: BLOB_PREFIX,
  dryRun,
  isCompressed: (name) => COMPRESSED.test(name),
});

// A fixed time, so that the version changes only when the contents do.
const PACKED_AT = 1_700_000_000;
const fileNode = (name, size, mtime, content) => [
  name,
  size,
  mtime,
  S_IFREG | 0o644,
  OWNER_ID,
  OWNER_ID,
  content,
];
const folderNode = (name, children) => [
  name,
  0,
  PACKED_AT,
  S_IFDIR | 0o755,
  OWNER_ID,
  OWNER_ID,
  children.sort((a, b) => (a[0] < b[0] ? -1 : 1)),
];

const blobNode = async (name, data) =>
  fileNode(name, data.length, PACKED_AT, await blobs.store(data, name));

const films = [];
const subtitles = [];
const meta = [];
let bytes = 0;
const notes = [];

const names = (await readdir(from)).filter((name) => VIDEO_FILE.test(name)).sort();
for (const name of names) {
  const worked = cleanTitle(name);
  const title = betterTitles[worked] ?? worked;
  const ext = extname(name).toLowerCase();
  const standIn = join(workDir, `${title}${ext}`);
  const source = existsSync(standIn) ? standIn : join(from, name);
  const { size, mtimeMs } = await lstat(source);

  console.log(`${title}: reading`);
  const hash = await hashOf(source);
  const stored = `${hash}${ext}`;
  if (!dryRun && !existsSync(join(outDir, stored))) {
    await copyFile(source, join(outDir, stored), fsConstants.COPYFILE_FICLONE);
  }
  films.push(
    fileNode(`${title}${ext}`, size, Math.floor(mtimeMs / 1000), `${BLOB_PREFIX}${stored}`),
  );
  bytes += size;

  const info = await probe(source);
  const facts = filmFacts(info);

  console.log(`${title}: pictures`);
  const sheets = dryRun ? [] : await previewSheetFiles(source);
  const bars = dryRun ? null : await barsOf(source, facts);
  const backdrop = await still(source, Math.round(facts.duration * 0.2), 1280, bars);
  const found = await posterOf(title);
  if (!found) notes.push(`${title}: a frame stands in for the poster`);
  const poster = found ?? (await still(source, Math.round(facts.duration * 0.1), 640, bars));

  const rowHeight = Math.round((PREVIEW.width * facts.height) / facts.width / 2) * 2;
  const manifest = {
    title,
    ...facts,
    chapters: chaptersFrom(info),
    previews: {
      ...PREVIEW,
      height: rowHeight,
      sheets: sheets.length || previewSheets(facts.duration),
    },
  };
  meta.push(
    await blobNode(`${title}.json`, Buffer.from(JSON.stringify(manifest))),
    await blobNode(`${title}.jpg`, poster),
    await blobNode(`${title}.backdrop.jpg`, backdrop),
  );
  for (const [index, sheet] of sheets.entries()) {
    meta.push(await blobNode(`${title}.sheet-${index}.jpg`, sheet));
  }

  for (const file of await readdir(workDir)) {
    if (file.startsWith(`${title}.`) && file.endsWith('.srt')) {
      subtitles.push(await blobNode(file, await readFile(join(workDir, file))));
    }
  }
}

const fsroot = [...films];
if (subtitles.length) fsroot.push(folderNode('Subtitles', subtitles));
fsroot.push(folderNode('.meta', meta));
fsroot.sort((a, b) => (a[0] < b[0] ? -1 : 1));

const packed = packIndex(fsroot, bytes);
if (!dryRun) await writeIndex(outDir, packed);

const gb = (n) => `${(n / 1e9).toFixed(1)} GB`;
console.log(
  `${films.length} films, ${gb(bytes)}; ${subtitles.length} subtitle files; ` +
    `${blobs.stored} new small files; version ${packed.version}`,
);
for (const note of notes) console.log(note);
