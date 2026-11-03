#!/usr/bin/env node
// Packs the language and framework folders of the Development Tools folder into
// a tree the desktop merges into the guest's home folder (system/vm/worker/merge-tree.ts).
//
// Usage: node pack-projects.mjs [--dry-run] [--list=FILE]
//
// --list writes every path that goes in, with its size, for review before a deploy.
//
// projects.config.json says which folders go in. Inside a git repository only
// what git would keep counts, so ignored data and builds stay behind.
// Dependencies are never carried. Credentials, browser profiles and stored data
// are left out or removed, because a deployment serves these files to anyone who asks.
//
// Output goes to apps/web/public/images/projects/, which git ignores:
//   index.json.gz  the tree, in v86's format (see pack-rootfs.mjs)
//   version.txt    changes whenever the tree does
//   <hash>.bin.zst file contents, stored once each and fetched when first read
// and the list of what was left out to tools/image/projects-report.txt.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { lstat, mkdir, readFile, readdir, readlink, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { constants, gzipSync, zstdCompress } from 'node:zlib';

import { scanHistory } from './history-scan.mjs';
import {
  COMPRESSED,
  GENERATED_DIRS,
  isAlwaysSkipped,
  isPrivateData,
  isSecretFile,
  redactCredentials,
  removeBrowserProfiles,
} from './project-filter.mjs';

const run = promisify(execFile);
const zstd = promisify(zstdCompress);
const here = dirname(fileURLToPath(import.meta.url));
const dryRun = process.argv.includes('--dry-run');
const listPath = process.argv.find((arg) => arg.startsWith('--list='))?.slice('--list='.length);

const config = JSON.parse(await readFile(join(here, '..', 'projects.config.json'), 'utf8'));
const repo = resolve(here, '..', '..', '..');
const sourceRoot = resolve(repo, config.source);
const outDir = join(repo, 'apps', 'web', 'public', 'images', 'projects');
/** Not in out/: the image build publishes everything there. */
const reportPath = join(here, '..', 'projects-report.txt');
const withHistory = new Set(config.withHistory);
/** Passwords of demo logins that projects document; not secrets, and needed to sign in. */
const keep = config.demoPasswords ?? [];
/** Invented data a project ships to try it with, named one file at a time. */
const sampleData = new Set(config.sampleData ?? []);

/** The emulator reads a whole file into memory the first time it's opened. */
const MAX_FILE = 20 * 1024 * 1024;
const MAX_HISTORY_FILE = 100 * 1024 * 1024;
/** Credentials live in small files; don't read a dataset looking for them. */
const MAX_SCANNED = 2 * 1024 * 1024;
/** The guest's account owns everything in its home folder. */
const OWNER_ID = 1000;
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const S_IFLNK = 0o120000;
/** v86 resolves content names against the root filesystem's folder. */
const BLOB_PREFIX = '../projects/';
const CONCURRENT = availableParallelism() * 2;

const stats = { files: 0, bytes: 0, stored: 0, storedBytes: 0 };
const report = {
  browserProfiles: [],
  secretFiles: [],
  privateData: [],
  historyLeftOut: [],
  redacted: [],
  tooLarge: [],
  unreadable: [],
};
const seen = new Set();
const waiting = [];
let running = 0;

/** Runs at most CONCURRENT jobs at once, the rest in the order they asked. */
async function limit(job) {
  if (running < CONCURRENT) running++;
  else await new Promise((start) => waiting.push(start));
  try {
    return await job();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

/** Stores the contents once, and returns the name v86 fetches them by. */
async function store(data, name) {
  const short = createHash('sha256').update(data).digest('hex').slice(0, 24);
  const fileName = `${short}.bin.zst`;
  const target = join(outDir, fileName);
  if (!seen.has(short)) {
    seen.add(short);
    if (!dryRun && !existsSync(target)) {
      const level = COMPRESSED.test(name) ? 1 : 6;
      const packed = await zstd(data, { params: { [constants.ZSTD_c_compressionLevel]: level } });
      await writeFile(target, packed);
      stats.stored++;
      stats.storedBytes += packed.length;
    }
  }
  return `${BLOB_PREFIX}${fileName}`;
}

/** The node for a regular file, or null when it stays behind. */
async function packFile(path, name, st, inHistory) {
  const shown = relative(sourceRoot, path);
  if (!inHistory && isSecretFile(name)) {
    report.secretFiles.push(shown);
    return null;
  }
  if (!inHistory && isPrivateData(name) && !sampleData.has(shown)) {
    report.privateData.push(shown);
    return null;
  }
  if (st.size > (inHistory ? MAX_HISTORY_FILE : MAX_FILE)) {
    report.tooLarge.push(`${(st.size / 1e6).toFixed(0)} MB  ${shown}`);
    return null;
  }
  let data;
  try {
    data = await readFile(path);
  } catch {
    report.unreadable.push(shown);
    return null;
  }
  if (!inHistory && data.length <= MAX_SCANNED) {
    const cleaned = redactCredentials(name, data, { keep });
    if (cleaned) {
      data = Buffer.from(cleaned.text);
      report.redacted.push(`${shown}  (${cleaned.kinds.join(', ')})`);
    }
  }
  stats.files++;
  stats.bytes += data.length;
  const mode = S_IFREG | (st.mode & 0o111 ? 0o755 : 0o644);
  const content = await store(data, name);
  return [name, data.length, Math.floor(st.mtimeMs / 1000), mode, OWNER_ID, OWNER_ID, content];
}

/** A relative link stays a link; an absolute one means nothing in the guest. */
async function packLink(path, name, st) {
  const target = await readlink(path);
  if (isAbsolute(target)) return null;
  const mtime = Math.floor(st.mtimeMs / 1000);
  return [name, target.length, mtime, S_IFLNK | 0o777, OWNER_ID, OWNER_ID, target];
}

/** A folder in the tree being built; null-prototype so one called "constructor" is safe. */
const folder = (tree, name) => (tree[name] ??= Object.create(null));

/** Turns a tree of { name: subtree, or null for a file } into v86 nodes. */
async function packTree(tree, dir, inHistory = false) {
  const nodes = await Promise.all(
    Object.entries(tree).map(async ([name, sub]) => {
      const path = join(dir, name);
      const st = await lstat(path).catch(() => null);
      if (!st) return null;
      if (sub !== null) {
        const children = await packTree(sub, path, inHistory || name === '.git');
        const mtime = Math.floor(st.mtimeMs / 1000);
        return [name, 0, mtime, S_IFDIR | 0o755, OWNER_ID, OWNER_ID, children];
      }
      return limit(async () => {
        if (st.isSymbolicLink()) return packLink(path, name, st);
        return st.isFile() ? packFile(path, name, st, inHistory) : null;
      });
    }),
  );
  return nodes.filter(Boolean).sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

/** Every file git would keep in a repository; nested repositories are walked themselves. */
async function listRepository(dir, tree, withGit) {
  let listing;
  try {
    const args = ['-C', dir, 'ls-files', '-co', '--exclude-standard', '-z'];
    const { stdout } = await run('git', args, { maxBuffer: 1 << 28 });
    listing = stdout.split('\0').filter(Boolean);
  } catch {
    // A broken repository is just a folder.
    return listFolder(dir, tree);
  }
  for (const entry of listing) {
    const parts = entry.replace(/\/$/, '').split('/');
    if (parts.some(isAlwaysSkipped)) continue;
    const path = join(dir, ...parts);
    const st = await lstat(path).catch(() => null);
    if (!st) continue;
    let at = tree;
    for (const part of parts.slice(0, -1)) at = folder(at, part);
    const name = parts[parts.length - 1];
    if (st.isDirectory()) await listAny(path, folder(at, name), false);
    else at[name] = null;
  }
  if (withGit) await listHistory(join(dir, '.git'), folder(tree, '.git'));
}

/** The whole of .git, so the project's log works in the guest. Sample hooks are noise. */
async function listHistory(dir, tree) {
  for (const name of await readdir(dir)) {
    const path = join(dir, name);
    const st = await lstat(path);
    if (st.isDirectory()) await listHistory(path, folder(tree, name));
    else if (!name.endsWith('.sample')) tree[name] = null;
  }
}

/** A folder outside git: everything but what a build or an install produces. */
async function listFolder(dir, tree) {
  for (const name of await readdir(dir).catch(() => [])) {
    if (isAlwaysSkipped(name) || name === '.git') continue;
    const path = join(dir, name);
    const st = await lstat(path).catch(() => null);
    if (!st) continue;
    if (st.isDirectory()) {
      if (!GENERATED_DIRS.has(name)) await listAny(path, folder(tree, name), false);
    } else {
      tree[name] = null;
    }
  }
}

async function listAny(dir, tree, withGit) {
  if (existsSync(join(dir, '.git'))) await listRepository(dir, tree, withGit);
  else await listFolder(dir, tree);
}

/** Whether a project's .git goes in the pack: asked for, and nothing to hide in it. */
async function historyTravels(project, dir) {
  if (!withHistory.has(project)) return false;
  const prefix = `${project}/`;
  const samples = [...sampleData].flatMap((path) =>
    path.startsWith(prefix) ? [path.slice(prefix.length)] : [],
  );
  const found = await scanHistory(dir, { keep, samples });
  if (found.length) report.historyLeftOut.push(`${project}: ${found.join(', ')}`);
  return found.length === 0;
}

/** A folder of projects: its loose files, then each project. */
async function listProjects(name) {
  const base = join(sourceRoot, name);
  const tree = Object.create(null);
  for (const entry of await readdir(base)) {
    if (isAlwaysSkipped(entry) || entry === '.git') continue;
    const path = join(base, entry);
    const st = await lstat(path);
    if (!st.isDirectory()) {
      tree[entry] = null;
    } else if (!GENERATED_DIRS.has(entry)) {
      await listAny(path, folder(tree, entry), await historyTravels(`${name}/${entry}`, path));
    }
  }
  return tree;
}

if (!dryRun) await mkdir(outDir, { recursive: true });

const fsroot = [];
for (const name of config.folders) {
  const base = join(sourceRoot, name);
  const st = await lstat(base).catch(() => null);
  if (!st?.isDirectory()) {
    console.warn(`no such folder: ${name}`);
    continue;
  }
  const before = stats.files;
  const projects = await listProjects(name);
  report.browserProfiles.push(...removeBrowserProfiles(projects, `${name}/`));
  const children = await packTree(projects, base);
  const mtime = Math.floor(st.mtimeMs / 1000);
  fsroot.push([name, 0, mtime, S_IFDIR | 0o755, OWNER_ID, OWNER_ID, children]);
  console.log(`${name}: ${stats.files - before} files`);
}

const tree = JSON.stringify({ fsroot, version: 3, size: stats.bytes });
const version = createHash('sha256').update(tree).digest('hex').slice(0, 16);
const index = gzipSync(tree);

const lines = [
  `Browser profiles left out (${report.browserProfiles.length}):`,
  ...report.browserProfiles.sort(),
  '',
  `Left out because the name says credentials (${report.secretFiles.length}):`,
  ...report.secretFiles.sort(),
  '',
  `Left out as stored data (${report.privateData.length}):`,
  ...report.privateData.sort(),
  '',
  `Credentials removed from the contents (${report.redacted.length}):`,
  ...report.redacted.sort(),
  '',
  `Git history left out, since it holds these (${report.historyLeftOut.length}):`,
  ...report.historyLeftOut.sort(),
  '',
  `Left out for size, over ${MAX_FILE / 1e6} MB (${report.tooLarge.length}):`,
  ...report.tooLarge.sort(),
  '',
  `Unreadable (${report.unreadable.length}):`,
  ...report.unreadable.sort(),
  '',
];
await writeFile(reportPath, lines.join('\n'));

/** Each file as "size path", depth first. */
function listing(nodes, parent = '') {
  return nodes.flatMap((node) => {
    const path = parent + node[0];
    return Array.isArray(node[6]) ? listing(node[6], `${path}/`) : [`${node[1]} ${path}`];
  });
}
if (listPath) await writeFile(listPath, `${listing(fsroot).join('\n')}\n`);

if (!dryRun) {
  await writeFile(join(outDir, 'index.json.gz'), index);
  await writeFile(join(outDir, 'version.txt'), `${version}\n`);
}

const mb = (n) => `${(n / 1e6).toFixed(0)} MB`;
console.log(
  `${stats.files} files, ${mb(stats.bytes)}; ${stats.stored} new blobs, ${mb(stats.storedBytes)}; ` +
    `index ${(index.length / 1e6).toFixed(1)} MB (${(tree.length / 1e6).toFixed(1)} MB unpacked); version ${version}`,
);
console.log(
  `left out: ${report.browserProfiles.length} browser profiles, ${report.secretFiles.length} credential files, ` +
    `${report.privateData.length} data files, ${report.tooLarge.length} over the size limit; ` +
    `removed credentials from ${report.redacted.length} files, kept history out of ${report.historyLeftOut.length}. See ${relative(repo, reportPath)}`,
);
