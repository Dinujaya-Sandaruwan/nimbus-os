// What the packs of files merged into a guest's home folder have in common:
// nodes in v86's tree format, blobs stored once each, and the index that lists them.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { constants, gzipSync, zstdCompress } from 'node:zlib';

const zstd = promisify(zstdCompress);

/** The guest's account owns everything in its home folder. */
export const OWNER_ID = 1000;
export const S_IFDIR = 0o040000;
export const S_IFREG = 0o100000;
export const S_IFLNK = 0o120000;

/** A function that runs at most `concurrent` jobs at once, the rest in the order they asked. */
export function limiter(concurrent) {
  const waiting = [];
  let running = 0;
  return async function limit(job) {
    if (running < concurrent) running++;
    else await new Promise((start) => waiting.push(start));
    try {
      return await job();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

/**
 * Where a pack's file contents go. `store` saves contents once and returns the
 * name v86 fetches them by; `stored` and `storedBytes` count what was new.
 * `prefix` is relative to the root filesystem's folder, which v86 resolves names against.
 */
export function blobStore({ outDir, prefix, dryRun, isCompressed }) {
  const seen = new Set();
  const blobs = {
    stored: 0,
    storedBytes: 0,
    async store(data, name) {
      const short = createHash('sha256').update(data).digest('hex').slice(0, 24);
      const fileName = `${short}.bin.zst`;
      const target = join(outDir, fileName);
      if (!seen.has(short)) {
        seen.add(short);
        if (!dryRun && !existsSync(target)) {
          const level = isCompressed(name) ? 1 : 6;
          const params = { [constants.ZSTD_c_compressionLevel]: level };
          const packed = await zstd(data, { params });
          await writeFile(target, packed);
          blobs.stored++;
          blobs.storedBytes += packed.length;
        }
      }
      return `${prefix}${fileName}`;
    },
  };
  return blobs;
}

/** The tree as v86 reads it, and the version that changes whenever the tree does. */
export function packIndex(fsroot, size) {
  const tree = JSON.stringify({ fsroot, version: 3, size });
  const version = createHash('sha256').update(tree).digest('hex').slice(0, 16);
  return { tree, version, index: gzipSync(tree) };
}

export async function writeIndex(outDir, { version, index }) {
  await writeFile(join(outDir, 'index.json.gz'), index);
  await writeFile(join(outDir, 'version.txt'), `${version}\n`);
}
