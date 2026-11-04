#!/usr/bin/env node
// Puts the owner's packs next to a built desktop, so its machines fill ~/Books, ~/Music and
// ~/Videos. Whoever can reach that server can download them: docs/deploy.md says what follows.
//
// Usage: pnpm image:ship --to=<built desktop> [--packs=books,music,videos]
//
// Only what machines fetch is copied, never a pack's work folder. Files are cloned where the
// disk can, so a film costs no extra room on the same volume.
import { constants as fsConstants, existsSync, statSync } from 'node:fs';
import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_PACKS = ['books', 'music', 'videos'];

/** The same rule as apps/web/local-pack-plugin.ts: nothing else in a pack is for serving. */
const PACK_FILE =
  /^(?:version\.txt|index\.json\.gz|[0-9a-f]{24}\.(?:bin\.zst|mkv|mp4|m4v|webm|mov|mp3|m4a|aac|flac|ogg|opus|wav))$/;

const WEB_APP = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web');

/**
 * Copies each named pack from `<webApp>/.<name>-pack` into `<to>/images/<name>`, and takes
 * away what an older copy held. Returns what went, or throws before copying anything if a
 * pack hasn't been made.
 */
export async function shipPacks({ to, packs = DEFAULT_PACKS, webApp = WEB_APP }) {
  for (const pack of packs) {
    if (!existsSync(join(webApp, `.${pack}-pack`, 'version.txt'))) {
      throw new Error(`There is no ${pack} pack yet: run pnpm image:${pack} first`);
    }
  }
  const shipped = [];
  for (const pack of packs) {
    const source = join(webApp, `.${pack}-pack`);
    const target = join(to, 'images', pack);
    await mkdir(target, { recursive: true });
    const names = (await readdir(source)).filter((name) => PACK_FILE.test(name));
    let bytes = 0;
    for (const name of names) {
      bytes += statSync(join(source, name)).size;
      // A clone can't be overwritten in place on every disk, and a stale index must go.
      await rm(join(target, name), { force: true });
      await copyFile(join(source, name), join(target, name), fsConstants.COPYFILE_FICLONE);
    }
    for (const name of await readdir(target)) {
      if (!names.includes(name)) await rm(join(target, name), { recursive: true });
    }
    shipped.push({ pack, files: names.length, bytes });
  }
  return shipped;
}

export const describeShipped = ({ pack, files, bytes }) =>
  `${pack}: ${files} files, ${(bytes / 1e9).toFixed(1)} GB`;

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const option = (name) =>
    process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
  const to = option('to');
  if (!to) {
    console.error('Usage: pnpm image:ship --to=<built desktop> [--packs=books,music,videos]');
    process.exit(1);
  }
  try {
    const packs = option('packs')?.split(',').filter(Boolean);
    const shipped = await shipPacks({ to: resolve(to), ...(packs ? { packs } : {}) });
    for (const entry of shipped) console.log(describeShipped(entry));
    console.log('Anyone who can reach this server can download these: see docs/deploy.md.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
