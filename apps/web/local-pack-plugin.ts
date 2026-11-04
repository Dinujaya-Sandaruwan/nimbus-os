import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

import type { Plugin } from 'vite';

/** Everything a pack holds, in one flat folder. Nothing else is ever served. */
const PACK_FILE =
  /^(?:version\.txt|index\.json\.gz|[0-9a-f]{24}\.(?:bin\.zst|mkv|mp4|m4v|webm|mov|mp3|m4a|aac|flac|ogg|opus|wav))$/;

/** Videos and songs are kept as they are, because a browser plays them straight from here. */
const MEDIA_TYPES: Record<string, string> = {
  mkv: 'video/x-matroska',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  flac: 'audio/flac',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  wav: 'audio/wav',
};

/** A blob's name is its hash, so a blob never changes; the other two do. */
function cacheControl(name: string): string {
  return /^[0-9a-f]{24}\./.test(name) ? 'public, max-age=31536000, immutable' : 'no-cache';
}

function contentType(name: string): string {
  if (name === 'version.txt') return 'text/plain';
  return MEDIA_TYPES[name.slice(name.lastIndexOf('.') + 1)] ?? 'application/octet-stream';
}

/**
 * The bytes a Range header asks for, or null when it can't be met. One range
 * only: that's all a video element or a machine asks for.
 */
export function parseRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const [, first = '', last = ''] = match;
  if (!first && !last) return null;
  // "bytes=-500" means the last 500 bytes.
  const start = first ? Number(first) : Math.max(0, size - Number(last));
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start > end || start >= size ? null : { start, end };
}

/** Answers for the files of a pack, and passes on anything else. */
export function packMiddleware(dir: string, route: string) {
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const pathname = (req.url ?? '').split('?')[0] ?? '';
    const name = pathname.startsWith(route) ? pathname.slice(route.length) : '';
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !PACK_FILE.test(name)) {
      next();
      return;
    }
    const file = join(dir, name);
    const stats = statSync(file, { throwIfNoEntry: false });
    if (!stats?.isFile()) {
      next();
      return;
    }
    // Sent as they are: machines unpack these themselves, so no Content-Encoding.
    res.setHeader('Content-Type', contentType(name));
    res.setHeader('Cache-Control', cacheControl(name));
    res.setHeader('Accept-Ranges', 'bytes');
    const asked = req.headers.range;
    const range = asked ? parseRange(asked, stats.size) : null;
    if (asked && !range) {
      res.statusCode = 416;
      res.setHeader('Content-Range', `bytes */${stats.size}`);
      res.end();
      return;
    }
    if (range) {
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${stats.size}`);
    }
    res.setHeader('Content-Length', range ? range.end - range.start + 1 : stats.size);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(file, range ?? {});
    // A video element drops its request whenever the viewer seeks.
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  };
}

/**
 * Serves a pack of the owner's files at /images/<folder>/, where machines look
 * for it, from the development and preview servers. They stay out of `public/`,
 * whose contents every build publishes, and a build refuses to run if a copy has
 * found its way in there: going out with a release is a separate, deliberate
 * step (pnpm image:ship, docs/deploy.md).
 */
export function localPack(dir: string, folder: string): Plugin {
  const route = `/images/${folder}/`;
  let publicDir = '';
  let building = false;
  return {
    name: `pepol:${folder}-pack`,
    config: () => ({ server: { watch: { ignored: [`${dir}/**`] } } }),
    configResolved(config) {
      publicDir = config.publicDir;
      building = config.command === 'build';
    },
    configureServer(server) {
      server.middlewares.use(packMiddleware(dir, route));
    },
    configurePreviewServer(server) {
      server.middlewares.use(packMiddleware(dir, route));
    },
    buildStart() {
      if (building && publicDir && existsSync(join(publicDir, 'images', folder))) {
        this.error(
          `public/images/${folder} would publish the owner's files: move it out before building`,
        );
      }
    },
  };
}
