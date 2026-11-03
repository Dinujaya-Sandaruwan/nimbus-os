import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

import type { Plugin } from 'vite';

/** Everything a pack holds, in one flat folder. Nothing else is ever served. */
const PACK_FILE = /^(?:version\.txt|index\.json\.gz|[0-9a-f]{24}\.bin\.zst)$/;

/** A blob's name is its hash, so a blob never changes; the other two do. */
function cacheControl(name: string): string {
  return name.endsWith('.bin.zst') ? 'public, max-age=31536000, immutable' : 'no-cache';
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
    res.setHeader(
      'Content-Type',
      name === 'version.txt' ? 'text/plain' : 'application/octet-stream',
    );
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Cache-Control', cacheControl(name));
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  };
}

/**
 * Serves a pack of the owner's files at /images/<folder>/, where machines look
 * for it, from the development and preview servers only. These files aren't for
 * publishing (docs/deploy.md), so they stay out of `public/`, whose contents
 * every build publishes, and a build refuses to run if a copy has found its way
 * in there.
 */
export function localPack(dir: string, folder: string): Plugin {
  const route = `/images/${folder}/`;
  let publicDir = '';
  let building = false;
  return {
    name: `nimbus:${folder}-pack`,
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
