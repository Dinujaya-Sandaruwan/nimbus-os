import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  APP_CSP,
  cacheControl,
  contentType,
  createStaticHandler,
  fileFor,
  parseRange,
} from './static.js';

describe('fileFor', () => {
  const root = join('/srv', 'pepol', 'web');

  it('maps paths into the folder', () => {
    // The folder itself (with a trailing separator); it is then served as index.html.
    expect(fileFor(root, '/')).toBe(join(root, '/'));
    expect(fileFor(root, '/assets/app.js')).toBe(join(root, 'assets', 'app.js'));
    expect(fileFor(root, '/images/My%20File.bin')).toBe(join(root, 'images', 'My File.bin'));
  });

  it('refuses paths that leave the folder or are malformed', () => {
    expect(fileFor(root, '/../secret')).toBeNull();
    expect(fileFor(root, '/assets/../../web-other/x')).toBeNull();
    expect(fileFor(root, '/%2e%2e/%2e%2e/etc/passwd')).toBeNull();
    expect(fileFor(root, '/a%00b')).toBeNull();
    expect(fileFor(root, '/%E0%A4%A')).toBeNull();
  });

  it('allows dots inside names', () => {
    expect(fileFor(root, '/assets/..hidden..js')).toBe(join(root, 'assets', '..hidden..js'));
  });
});

describe('contentType', () => {
  it('knows the types the desktop ships', () => {
    expect(contentType('x/index.html')).toBe('text/html; charset=utf-8');
    expect(contentType('a/v86.WASM')).toBe('application/wasm');
    expect(contentType('b/font.woff2')).toBe('font/woff2');
    expect(contentType('c/0a1b.bin.zst')).toBe('application/octet-stream');
    expect(contentType('images/bzImage')).toBe('application/octet-stream');
  });
});

describe('cacheControl', () => {
  it('keeps content-named files forever and revalidates the rest', () => {
    expect(cacheControl('/assets/index-abc123.js')).toMatch(/immutable/);
    expect(cacheControl('/images/rootfs/0a1b2c.bin.zst')).toMatch(/immutable/);
    expect(cacheControl('/images/manifest.json')).toBe('no-cache');
    expect(cacheControl('/')).toBe('no-cache');
  });
});

describe('parseRange', () => {
  it('reads the forms a player sends', () => {
    expect(parseRange('bytes=0-', 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=2-4', 10)).toEqual({ start: 2, end: 4 });
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange('bytes=5-99', 10)).toEqual({ start: 5, end: 9 });
  });

  it('refuses what it cannot meet', () => {
    expect(parseRange('bytes=10-', 10)).toBeNull();
    expect(parseRange('bytes=4-2', 10)).toBeNull();
    expect(parseRange('bytes=-', 10)).toBeNull();
    expect(parseRange('bytes=0-1,3-4', 10)).toBeNull();
    expect(parseRange('chunks=0-1', 10)).toBeNull();
  });
});

describe('serving a pack', () => {
  const folder = mkdtempSync(join(tmpdir(), 'pepol-static-'));
  const film = '/images/videos/0123456789abcdef01234567.mkv';
  let server: Server;
  let base = '';

  beforeAll(async () => {
    const handler = createStaticHandler(folder);
    writeFileSync(join(folder, '0123456789abcdef01234567.mkv'), '0123456789');
    server = createServer((req, res) => {
      void handler(req, res, '/0123456789abcdef01234567.mkv');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });

  afterAll(() => {
    server.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it('sends the whole file, and says it can send parts', async () => {
    const response = await fetch(base);
    expect(response.status).toBe(200);
    expect(response.headers.get('accept-ranges')).toBe('bytes');
    expect(await response.text()).toBe('0123456789');
  });

  it('sends the part a player asks for', async () => {
    const response = await fetch(base, { headers: { range: 'bytes=2-4' } });
    expect(response.status).toBe(206);
    expect(response.headers.get('content-range')).toBe('bytes 2-4/10');
    expect(response.headers.get('content-length')).toBe('3');
    expect(await response.text()).toBe('234');
  });

  it('turns down a part past the end', async () => {
    const response = await fetch(base, { headers: { range: 'bytes=50-' } });
    expect(response.status).toBe(416);
    expect(response.headers.get('content-range')).toBe('bytes */10');
  });

  it('keeps hash-named pack files forever', () => {
    expect(cacheControl(film)).toContain('immutable');
    expect(cacheControl('/images/videos/version.txt')).toBe('no-cache');
    expect(cacheControl('/images/videos/index.json.gz')).toBe('no-cache');
  });

  it('names the types of films and songs', () => {
    expect(contentType('a.mkv')).toBe('video/x-matroska');
    expect(contentType('a.mp3')).toBe('audio/mpeg');
  });
});

describe('the policy on a page', () => {
  const folder = mkdtempSync(join(tmpdir(), 'pepol-pages-'));
  let server: Server;
  let base = '';

  beforeAll(async () => {
    mkdirSync(join(folder, 'assets'));
    writeFileSync(join(folder, 'code.html'), '<html></html>');
    writeFileSync(join(folder, 'assets', 'frame.html'), '<html></html>');
    const handler = createStaticHandler(folder);
    server = createServer((req, res) => {
      void handler(req, res, req.url ?? '/');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  });

  afterAll(() => {
    server.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it('holds a page of the desktop to the desktop policy', async () => {
    const response = await fetch(`${base}/code.html`);
    expect(response.headers.get('content-security-policy')).toBe(APP_CSP);
  });

  it("leaves Code's own frames to the policy they carry", async () => {
    const response = await fetch(`${base}/assets/frame.html`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toBeNull();
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  });
});

describe('APP_CSP', () => {
  it('lets Code read its built-in extensions and start a worker from memory', () => {
    expect(APP_CSP).toMatch(/connect-src [^;]*data:/);
    expect(APP_CSP).toMatch(/worker-src [^;]*blob:/);
  });

  it('still only runs scripts from the desktop and YouTube', () => {
    expect(APP_CSP).toContain("script-src 'self' 'wasm-unsafe-eval' https://www.youtube.com;");
  });

  it('lets pictures held in the page be read when a window is captured', () => {
    expect(APP_CSP).toContain("connect-src 'self' blob:");
  });

  it('is the policy the deployment guide gives, so Music’s player works in both', () => {
    const guide = readFileSync(new URL('../../../../docs/deploy.md', import.meta.url), 'utf8');
    const given = [...guide.matchAll(/Content-Security-Policy "([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(given.length).toBeGreaterThanOrEqual(2);
    for (const policy of given) expect(policy).toBe(APP_CSP);
  });
});
