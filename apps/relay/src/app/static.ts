/**
 * Serves the built desktop (apps/web/dist) so one process can run the
 * whole of Pepol: the page, its assets and the Linux image, next to the
 * relay. Caching and the Content Security Policy follow docs/deploy.md.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mkv': 'video/x-matroska',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.wav': 'audio/wav',
};

/** The policy the desktop is tested with (see docs/deploy.md). */
export const APP_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https: http:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  // Code fetches its built-in extensions from data: URLs. Open VSX, cover art and the reader's
  // voice all redirect to hosts of their own, and img-src already reaches any site.
  "connect-src 'self' blob: data: https:",
  "worker-src 'self' blob:",
  "frame-src 'self' blob: https://www.youtube-nocookie.com https://www.youtube.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function contentType(path: string): string {
  return TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

/** A pack's file contents are named after their hash. */
const PACK_BLOB = /^\/images\/[a-z]+\/[0-9a-f]{24}\./;

/** Files whose names change when their content does can be kept forever. */
export function cacheControl(pathname: string): string {
  if (
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/images/rootfs/') ||
    PACK_BLOB.test(pathname)
  ) {
    return 'public, max-age=31536000, immutable';
  }
  return 'no-cache';
}

/**
 * Maps a URL path to a file under `root`, or null when it would leave the
 * folder or is not a valid path.
 */
export function fileFor(root: string, pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || !decoded.startsWith('/')) return null;
  const file = normalize(join(root, decoded));
  const base = normalize(root.endsWith(sep) ? root : root + sep);
  if (file !== normalize(root) && !file.startsWith(base)) return null;
  return file;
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

function sendText(res: ServerResponse, status: number, text: string, extra = {}): void {
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
    ...extra,
  });
  res.end(text);
}

/**
 * Serves `root`. There is deliberately no fallback to index.html: the
 * desktop has no client-side routes, and a missing image file must be a 404
 * rather than HTML the emulator would read as file contents.
 */
export function createStaticHandler(root: string) {
  return async (req: IncomingMessage, res: ServerResponse, pathname: string): Promise<void> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendText(res, 405, 'Method not allowed', { allow: 'GET, HEAD' });
      return;
    }
    let file = fileFor(root, pathname);
    if (!file) {
      sendText(res, 400, 'Bad request');
      return;
    }
    let info = await stat(file).catch(() => null);
    if (info?.isDirectory()) {
      file = join(file, 'index.html');
      info = await stat(file).catch(() => null);
    }
    if (!info?.isFile()) {
      sendText(res, 404, 'Not found');
      return;
    }

    const modified = new Date(Math.floor(info.mtimeMs / 1000) * 1000);
    const headers: Record<string, string | number> = {
      'content-type': contentType(file),
      'cache-control': cacheControl(pathname),
      'last-modified': modified.toUTCString(),
      'x-content-type-options': 'nosniff',
      'accept-ranges': 'bytes',
    };
    if (file.endsWith('.html')) {
      // Pages in assets are Code's own frames: each carries the policy it needs, and a second
      // policy on top would stop the inline script that starts its extensions.
      if (!pathname.startsWith('/assets/')) headers['content-security-policy'] = APP_CSP;
      headers['referrer-policy'] = 'no-referrer';
    }

    const since = Date.parse(req.headers['if-modified-since'] ?? '');
    if (!Number.isNaN(since) && modified.getTime() <= since) {
      res.writeHead(304, headers);
      res.end();
      return;
    }

    // A film is played by asking for pieces of it, and seeking asks for another.
    const asked = req.headers.range;
    const range = asked ? parseRange(asked, info.size) : null;
    if (asked && !range) {
      res.writeHead(416, { ...headers, 'content-range': `bytes */${info.size}` });
      res.end();
      return;
    }
    if (range) headers['content-range'] = `bytes ${range.start}-${range.end}/${info.size}`;
    headers['content-length'] = range ? range.end - range.start + 1 : info.size;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(file, range ?? {});
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  };
}
