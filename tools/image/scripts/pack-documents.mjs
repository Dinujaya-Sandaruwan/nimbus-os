#!/usr/bin/env node
// Packs the owner's own folders into a tree the desktop merges into ~/Documents
// (system/vm/worker/merge-tree.ts). They hold agreements, coursework and private
// notes, for this machine alone: docs/deploy.md says why.
//
// Usage: pnpm image:documents [--documents=<folder>] [--files=<list>] [--out=<folder>] [--report=<file>] [--dry-run]
//
// Besides the folders in documents.mjs, the files named in tools/image/documents-files.txt
// (one path per line, ignored by git) land directly in ~/Documents.
//
// The source folders are only ever read. Files are handled one at a time so a
// big pack doesn't crowd out everything else on the computer.
//
// Output goes to apps/web/.documents-pack/, which git ignores and builds never see:
//   index.json.gz  the tree, in v86's format (see pack-rootfs.mjs)
//   version.txt    changes whenever the tree does
//   <hash>.bin.zst file contents, stored once each and fetched when first read
// and what stayed behind to tools/image/documents-report.txt, also ignored.
import { lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  documentSources,
  EMPTY_FOLDERS,
  fileSkipReason,
  folderSkipReason,
  looseFilesIn,
} from './documents.mjs';
import { blobStore, OWNER_ID, packIndex, S_IFDIR, S_IFREG, writeIndex } from './pack-common.mjs';
import { COMPRESSED } from './project-filter.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '..', '..', '..');
const webApp = join(repo, 'apps', 'web');

const option = (name) =>
  process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const dryRun = process.argv.includes('--dry-run');
const documents = resolve(option('documents') ?? join(homedir(), 'Documents'));
const outDir = resolve(option('out') ?? join(webApp, '.documents-pack'));
const reportPath = resolve(option('report') ?? join(here, '..', 'documents-report.txt'));
const fileList = resolve(option('files') ?? join(here, '..', 'documents-files.txt'));
const BLOB_PREFIX = '../documents/';

const inside = (parent, path) => {
  const way = relative(parent, path);
  return way === '' || (!way.startsWith('..') && !way.startsWith('/'));
};

// Everything in public/ gets published, and these files must never be.
if (inside(join(webApp, 'public'), outDir)) {
  console.error('The pack must stay out of apps/web/public, which deployments publish.');
  process.exit(1);
}

const sources = documentSources(documents);
for (const { from } of sources) {
  if (inside(from, outDir) || inside(from, reportPath)) {
    console.error('The source folders are read-only: put the pack and the report elsewhere.');
    process.exit(1);
  }
}

if (!dryRun) await mkdir(outDir, { recursive: true });
const blobs = blobStore({
  outDir,
  prefix: BLOB_PREFIX,
  dryRun,
  isCompressed: (name) => COMPRESSED.test(name),
});

const counts = { files: 0, folders: 0, bytes: 0 };
/** What stayed behind, by reason. Paths stay in the report, which git ignores. */
const left = new Map();
const leave = (reason, path) => {
  const list = left.get(reason) ?? [];
  list.push(path);
  left.set(reason, list);
};

const seconds = (st) => Math.floor(st.mtimeMs / 1000);
const folderNode = (name, mtime, children) => [
  name,
  0,
  mtime,
  S_IFDIR | 0o755,
  OWNER_ID,
  OWNER_ID,
  children,
];

/** A file's node in v86's tree format, or null when it can't be read. */
async function packFile(name, path, st) {
  const data = await readFile(path).catch(() => null);
  if (!data) {
    leave('unreadable', path);
    return null;
  }
  const content = await blobs.store(data, name);
  counts.files++;
  counts.bytes += data.length;
  return [name, data.length, seconds(st), S_IFREG | 0o644, OWNER_ID, OWNER_ID, content];
}

/** A folder's node in v86's tree format, or null when it can't be read. */
async function packFolder(name, path) {
  const st = await lstat(path);
  let names;
  try {
    names = (await readdir(path)).sort();
  } catch (error) {
    leave(`unreadable (${error.code})`, path);
    return null;
  }
  const children = [];
  for (const childName of names) {
    const childPath = join(path, childName);
    const childStat = await lstat(childPath).catch(() => null);
    if (!childStat) {
      leave('unreadable', childPath);
    } else if (childStat.isDirectory()) {
      const reason = folderSkipReason(childName);
      if (reason) {
        leave(reason, childPath);
      } else {
        const child = await packFolder(childName, childPath);
        if (child) children.push(child);
      }
    } else if (childStat.isFile()) {
      const reason = fileSkipReason(childName, childStat.size);
      if (reason) {
        leave(reason, childPath);
      } else {
        const file = await packFile(childName, childPath, childStat);
        if (file) children.push(file);
      }
    } else {
      leave('link or special file', childPath);
    }
  }
  counts.folders++;
  return folderNode(name, seconds(st), children);
}

const now = Math.floor(Date.now() / 1000);
const fsroot = [];
for (const { name, from } of sources) {
  if (!(await lstat(from).catch(() => null))?.isDirectory()) {
    leave('missing source folder', from);
    fsroot.push(folderNode(name, now, []));
    continue;
  }
  const folder = await packFolder(name, from);
  if (folder) fsroot.push(folder);
}
const listed = await readFile(fileList, 'utf8').catch(() => '');
for (const path of looseFilesIn(listed, homedir())) {
  const st = await lstat(path).catch(() => null);
  const reason = st?.isFile() ? fileSkipReason(basename(path), st.size) : 'missing source file';
  if (reason) {
    leave(reason, path);
    continue;
  }
  const file = await packFile(basename(path), path, st);
  if (file) fsroot.push(file);
}
// A fixed time, so that these two don't change the version on every run.
for (const name of EMPTY_FOLDERS) fsroot.push(folderNode(name, 0, []));
fsroot.sort((a, b) => (a[0] < b[0] ? -1 : 1));

const packed = packIndex(fsroot, counts.bytes);
if (!dryRun) await writeIndex(outDir, packed);

await mkdir(dirname(reportPath), { recursive: true });
const lines = [`Version ${packed.version}, from ${documents}`, ''];
for (const [reason, paths] of [...left].sort(([a], [b]) => (a < b ? -1 : 1))) {
  lines.push(`${reason} (${paths.length}):`, ...paths.sort(), '');
}
await writeFile(reportPath, lines.join('\n'));

// Counts only: names of private files stay in the report.
const mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
console.log(
  `${counts.files} files in ${counts.folders} folders, ${mb(counts.bytes)}; ` +
    `${blobs.stored} new blobs, ${mb(blobs.storedBytes)}; version ${packed.version}`,
);
console.log(
  `left out: ${[...left].map(([reason, paths]) => `${paths.length} ${reason}`).join(', ') || 'nothing'}. ` +
    `See ${relative(process.cwd(), reportPath)}`,
);
