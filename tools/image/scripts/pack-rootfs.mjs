#!/usr/bin/env node
// Pack a root filesystem directory into the format v86 serves over 9p.
//
// Usage: node pack-rootfs.mjs <rootfs-dir> <out-json> <out-flat-dir>
//
// The output mirrors v86's tools/fs2json.py and copy-to-sha256.py:
//   - <out-json> describes the directory tree (format version 3). Every
//     regular file references its content by a truncated SHA-256 name.
//   - <out-flat-dir> holds the file contents, zstd compressed, named
//     <sha256[0:10]>.bin.zst. Identical files are stored once, and the
//     emulator only downloads a file when the guest first reads it.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { lstat, mkdir, readFile, readdir, readlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';

const VERSION = 3;
const HASH_LENGTH = 10;

const S_IFMT = 0o170000;
const S_IFREG = 0o100000;
const S_IFDIR = 0o040000;
const S_IFLNK = 0o120000;

const [rootDir, outJson, outFlat] = process.argv.slice(2);
if (!rootDir || !outJson || !outFlat) {
  console.error('usage: pack-rootfs.mjs <rootfs-dir> <out-json> <out-flat-dir>');
  process.exit(1);
}

await mkdir(outFlat, { recursive: true });

const seen = new Map(); // short hash -> full hash, to detect collisions
let totalSize = 0;
let fileCount = 0;
let storedCount = 0;
let storedBytes = 0;

/**
 * @param {string} dir absolute path of the directory to walk
 * @returns {Promise<unknown[]>} v86 JSON nodes for the directory's children
 */
async function walk(dir) {
  const entries = await readdir(dir);
  entries.sort();
  const nodes = [];
  for (const name of entries) {
    const path = join(dir, name);
    const st = await lstat(path);
    const type = st.mode & S_IFMT;
    // [name, size, mtime, mode, uid, gid, target|children|filename]
    const node = [name, st.size, Math.floor(st.mtimeMs / 1000), st.mode, st.uid, st.gid];

    if (type === S_IFDIR) {
      node[1] = 0;
      node.push(await walk(path));
    } else if (type === S_IFLNK) {
      node.push(await readlink(path));
    } else if (type === S_IFREG) {
      node.push(await storeFile(path));
      fileCount++;
    } else {
      // Device nodes, sockets and FIFOs are provided by devtmpfs at runtime.
      continue;
    }
    totalSize += node[1];
    nodes.push(node);
  }
  return nodes;
}

/**
 * @param {string} path
 * @returns {Promise<string>} the flat file name holding the content
 */
async function storeFile(path) {
  const data = await readFile(path);
  const hash = createHash('sha256').update(data).digest('hex');
  const short = hash.slice(0, HASH_LENGTH);
  const previous = seen.get(short);
  if (previous && previous !== hash) {
    throw new Error(`short hash collision between ${previous} and ${hash}`);
  }
  seen.set(short, hash);
  const fileName = `${short}.bin.zst`;
  const target = join(outFlat, fileName);
  if (!existsSync(target)) {
    const compressed = zstdCompressSync(data, {
      params: { [constants.ZSTD_c_compressionLevel]: 19 },
    });
    await writeFile(target, compressed);
    storedCount++;
    storedBytes += compressed.length;
  }
  return fileName;
}

const fsroot = await walk(rootDir);
await writeFile(outJson, JSON.stringify({ fsroot, version: VERSION, size: totalSize }));

const mib = (n) => `${(n / 1024 / 1024).toFixed(1)} MiB`;
console.log(
  `packed ${fileCount} files (${mib(totalSize)}); wrote ${storedCount} new blobs (${mib(storedBytes)})`,
);
