#!/usr/bin/env node
// Packs a folder of the owner's EPUB and PDF books into a tree the desktop
// merges into ~/Books (system/vm/worker/merge-tree.ts). These are copyrighted
// purchases and downloads, for this machine alone: docs/deploy.md says why.
//
// Usage: pnpm image:books --from=<folder> [--out=<folder>] [--report=<file>] [--dry-run]
//
// The source folder is only ever read. Books get tidy names ("Title - Author.epub"),
// exact copies are dropped, and PDFs too short to be books stay behind.
//
// Output goes to apps/web/.books-pack/, which git ignores and builds never see:
//   index.json.gz  the tree, in v86's format (see pack-rootfs.mjs)
//   version.txt    changes whenever the tree does
//   <hash>.bin.zst file contents, stored once each and fetched when first read
// and what happened to every file to tools/image/books-report.txt, also ignored.
// The tree holds each cover in .covers/<file name>.webp beside the books.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { bookFileName, epubBook, pdfBook, readEpub, uniqueBookName } from './books.mjs';
import { blobStore, OWNER_ID, packIndex, S_IFDIR, S_IFREG, writeIndex } from './pack-common.mjs';
import { COMPRESSED } from './project-filter.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..', '..');
const webApp = join(repo, 'apps', 'web');
const webRequire = createRequire(join(webApp, 'package.json'));

const option = (name) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = process.argv.includes('--dry-run');
const from = option('from');
const outDir = resolve(option('out') ?? join(webApp, '.books-pack'));
const reportPath = resolve(option('report') ?? join(here, '..', 'books-report.txt'));

/** Fewer pages than this is a letter or a form, not a book. */
const MIN_PDF_PAGES = 10;
/** The emulator reads a whole file into memory the first time it's opened. */
const MAX_BOOK = 100e6;
const COVER_HEIGHT = 600;
const COVER_QUALITY = 82;
const BLOB_PREFIX = '../books/';
const COVERS_FOLDER = '.covers';

const inside = (parent, path) => {
  const way = relative(parent, path);
  return way === '' || (!way.startsWith('..') && !way.startsWith('/'));
};

function refuse(message) {
  console.error(message);
  process.exit(1);
}

if (!from) refuse('Say which folder holds the books: --from=<folder>');
const source = resolve(from);
if (!(await lstat(source).catch(() => null))?.isDirectory()) {
  refuse('The folder given with --from does not exist.');
}
// Everything in public/ gets published, and these books must never be.
if (inside(join(webApp, 'public'), outDir)) {
  refuse('The pack must stay out of apps/web/public, which deployments publish.');
}
if (inside(source, outDir) || inside(source, reportPath)) {
  refuse('The source folder is read-only: put the pack and the report somewhere else.');
}

const sharp = webRequire('sharp');
const blobs = blobStore({
  outDir,
  prefix: BLOB_PREFIX,
  dryRun,
  isCompressed: (name) => COMPRESSED.test(name) || /\.epub$/i.test(name),
});
const report = {
  included: [],
  duplicates: [],
  notBooks: [],
  locked: [],
  unreadable: [],
  tooLarge: [],
  otherFiles: [],
  noCover: [],
  coverAtRuntime: [],
};

/** The books in a folder and those below it, in a stable order. Hidden files don't count. */
async function listFiles(dir) {
  const names = (await readdir(dir)).sort();
  const files = [];
  for (const name of names) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name);
    const st = await lstat(path);
    if (st.isDirectory()) files.push(...(await listFiles(path)));
    else if (st.isFile()) files.push({ path, st });
  }
  return files;
}

/** A small image, about a shelf's worth of detail. Null if it isn't one sharp can read. */
async function encodeCover(image) {
  try {
    return await sharp(image)
      .resize({ height: COVER_HEIGHT, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .webp({ quality: COVER_QUALITY })
      .toBuffer();
  } catch {
    return null;
  }
}

let pdfjs;
async function loadPdfjs() {
  if (!pdfjs) {
    const entry = webRequire.resolve('pdfjs-dist/legacy/build/pdf.mjs');
    pdfjs = {
      lib: await import(pathToFileURL(entry).href),
      root: join(dirname(entry), '..', '..'),
    };
  }
  return pdfjs;
}

/** How far into a PDF to look past blank pages for its cover. */
const COVER_PAGES = 3;
/** More letters than this on a page, and it's a page of the book rather than a cover. */
const MAX_COVER_LETTERS = 400;

/** Whether a page's RGBA pixels are all close to one colour. */
function looksBlank(pixels) {
  const STEP = 4 * 16;
  let count = 0;
  let sum = 0;
  let squares = 0;
  for (let at = 0; at + 2 < pixels.length; at += STEP) {
    const shade = (pixels[at] + pixels[at + 1] + pixels[at + 2]) / 3;
    count += 1;
    sum += shade;
    squares += shade * shade;
  }
  return count === 0 || squares / count - (sum / count) ** 2 < 9;
}

/** The first page with something to show, or null if that's a page of text or nothing does. */
async function drawCover(doc) {
  for (let number = 1; number <= Math.min(doc.numPages, COVER_PAGES); number += 1) {
    const page = await doc.getPage(number);
    const { items } = await page.getTextContent();
    const letters = items.reduce((sum, item) => sum + (item.str?.trim().length ?? 0), 0);
    if (letters > MAX_COVER_LETTERS) return null;
    const scale = COVER_HEIGHT / page.getViewport({ scale: 1 }).height;
    const viewport = page.getViewport({ scale });
    const { canvas, context } = doc.canvasFactory.create(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height),
    );
    await page.render({ canvas, viewport }).promise;
    if (!looksBlank(context.getImageData(0, 0, canvas.width, canvas.height).data)) {
      return encodeCover(canvas.toBuffer('image/png'));
    }
  }
  return null;
}

/** A PDF's page count and metadata, and its cover when Node can draw it. */
async function readPdf(data) {
  const { lib, root } = await loadPdfjs();
  const task = lib.getDocument({
    data: new Uint8Array(data),
    isEvalSupported: false,
    verbosity: lib.VerbosityLevel.ERRORS,
    standardFontDataUrl: `${join(root, 'standard_fonts')}/`,
    cMapUrl: `${join(root, 'cmaps')}/`,
    cMapPacked: true,
  });
  try {
    const doc = await task.promise;
    const { info } = await doc.getMetadata().catch(() => ({ info: {} }));
    let cover = null;
    let drawn = true;
    try {
      cover = await drawCover(doc);
    } catch {
      // No canvas here, or a page it can't draw: the desktop draws it when first seen.
      drawn = false;
    }
    return { pages: doc.numPages, title: info?.Title, author: info?.Author, cover, drawn };
  } finally {
    await task.destroy();
  }
}

/** The name and cover of a book, or null with the reason noted when it stays behind. */
async function examine(shown, data) {
  if (/\.pdf$/i.test(shown)) {
    const pdf = await readPdf(data);
    if (pdf.pages < MIN_PDF_PAGES) {
      report.notBooks.push(`${shown}  (${pdf.pages} of at least ${MIN_PDF_PAGES} pages)`);
      return null;
    }
    if (!pdf.drawn) report.coverAtRuntime.push(shown);
    else if (!pdf.cover) report.noCover.push(shown);
    return { book: pdfBook(pdf, basename(shown)), cover: pdf.cover, extension: '.pdf' };
  }

  const epub = readEpub(data);
  if (epub.encrypted) report.locked.push(shown);
  let cover = null;
  for (const image of epub.covers()) {
    cover = await encodeCover(Buffer.from(image));
    if (cover) break;
  }
  if (!cover) report.noCover.push(shown);
  return { book: epubBook(epub, basename(shown)), cover, extension: '.epub' };
}

if (!dryRun) await mkdir(outDir, { recursive: true });

const sizes = { books: 0, bytes: 0, covers: 0 };
const firstSeen = new Map();
const taken = new Set();
const bookNodes = [];
const coverNodes = [];
let newest = 0;

const node = (name, size, mtime, content) => [
  name,
  size,
  mtime,
  S_IFREG | 0o644,
  OWNER_ID,
  OWNER_ID,
  content,
];

for (const { path, st } of await listFiles(source)) {
  const shown = relative(source, path);
  if (!/\.(epub|pdf)$/i.test(path)) {
    report.otherFiles.push(shown);
    continue;
  }
  if (st.size > MAX_BOOK) {
    report.tooLarge.push(`${(st.size / 1e6).toFixed(0)} MB  ${shown}`);
    continue;
  }
  const data = await readFile(path);
  const hash = createHash('sha256').update(data).digest('hex');
  const copyOf = firstSeen.get(hash);
  if (copyOf !== undefined) {
    report.duplicates.push(`${shown}  (same bytes as ${copyOf})`);
    continue;
  }
  firstSeen.set(hash, shown);

  let found;
  try {
    found = await examine(shown, data);
  } catch (error) {
    report.unreadable.push(`${shown}  (${error.message})`);
    continue;
  }
  if (!found) continue;

  const name = uniqueBookName(bookFileName(found.book, found.extension), taken);
  const mtime = Math.floor(st.mtimeMs / 1000);
  newest = Math.max(newest, mtime);
  bookNodes.push(node(name, data.length, mtime, await blobs.store(data, name)));
  sizes.books++;
  sizes.bytes += data.length;
  report.included.push(name === basename(path) ? name : `${name}  (was ${shown})`);
  if (found.cover) {
    const coverName = `${name}.webp`;
    const content = await blobs.store(found.cover, coverName);
    coverNodes.push(node(coverName, found.cover.length, mtime, content));
    sizes.covers++;
    sizes.bytes += found.cover.length;
  }
}

const byName = (a, b) => (a[0] < b[0] ? -1 : 1);
const fsroot = [...bookNodes.sort(byName)];
if (coverNodes.length) {
  fsroot.unshift([
    COVERS_FOLDER,
    0,
    newest,
    S_IFDIR | 0o755,
    OWNER_ID,
    OWNER_ID,
    coverNodes.sort(byName),
  ]);
}
const packed = packIndex(fsroot, sizes.bytes);
if (!dryRun) await writeIndex(outDir, packed);

const section = (title, lines) => [`${title} (${lines.length}):`, ...lines.sort(), ''];
await mkdir(dirname(reportPath), { recursive: true });
await writeFile(
  reportPath,
  [
    `Version ${packed.version}, from ${source}`,
    '',
    ...section('Included', report.included),
    ...section('Exact copies dropped', report.duplicates),
    ...section('Not books', report.notBooks),
    ...section('Locked with DRM: kept, but no reader can open these', report.locked),
    ...section('Unreadable', report.unreadable),
    ...section(`Over ${MAX_BOOK / 1e6} MB`, report.tooLarge),
    ...section('Other kinds of file', report.otherFiles),
    ...section('No cover inside: shown with a generated one', report.noCover),
    ...section('Cover not drawn here: the desktop draws it when first seen', report.coverAtRuntime),
  ].join('\n'),
);

// Counts only: book titles stay in the report, which git ignores.
const mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
console.log(
  `${sizes.books} books, ${sizes.covers} covers, ${mb(sizes.bytes)}; ` +
    `${blobs.stored} new blobs, ${mb(blobs.storedBytes)}; version ${packed.version}`,
);
console.log(
  `left out: ${report.duplicates.length} exact copies, ${report.notBooks.length} not books, ` +
    `${report.unreadable.length} unreadable, ${report.tooLarge.length} too large; ` +
    `${report.locked.length} locked; ${report.noCover.length} with no cover inside. ` +
    `See ${relative(process.cwd(), reportPath)}`,
);
