// @vitest-environment node
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { build } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { localPack, packMiddleware } from './local-pack-plugin';

const BLOB = `${'ab12'.repeat(6)}.bin.zst`;

let root: string;
let server: Server;
let origin: string;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'books-pack-'));
  const pack = join(root, '.books-pack');
  mkdirSync(pack);
  writeFileSync(join(pack, 'version.txt'), 'abcdef0123456789\n');
  writeFileSync(join(pack, 'index.json.gz'), 'not really gzip');
  writeFileSync(join(pack, BLOB), 'blob bytes');
  writeFileSync(join(pack, 'report.txt'), 'never served');
  writeFileSync(join(root, 'secret.txt'), 'never served');

  const handle = packMiddleware(pack, '/images/books/');
  server = createServer((req, res) =>
    handle(req, res, () => {
      res.statusCode = 404;
      res.end();
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.close();
  rmSync(root, { recursive: true, force: true });
});

describe('serving the pack', () => {
  it('serves the version, uncached, even with a query', async () => {
    const response = await fetch(`${origin}/images/books/version.txt?t=1`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toBe('abcdef0123456789\n');
  });

  it('serves the index without claiming a content encoding', async () => {
    const response = await fetch(`${origin}/images/books/index.json.gz`);
    expect(response.headers.get('content-encoding')).toBeNull();
    expect(await response.text()).toBe('not really gzip');
  });

  it('lets blobs be cached for good', async () => {
    const response = await fetch(`${origin}/images/books/${BLOB}`);
    expect(response.headers.get('cache-control')).toContain('immutable');
    expect(await response.text()).toBe('blob bytes');
  });

  it('answers HEAD with the size and no body', async () => {
    const response = await fetch(`${origin}/images/books/${BLOB}`, { method: 'HEAD' });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-length')).toBe('10');
  });

  it.each([
    '/images/books/report.txt',
    '/images/books/../secret.txt',
    '/images/books/..%2Fsecret.txt',
    '/images/books/%2e%2e/secret.txt',
    '/images/books/',
    '/images/version.txt',
    `/images/books/${'cd34'.repeat(6)}.bin.zst`,
  ])('has nothing at %s', async (path) => {
    expect((await fetch(`${origin}${path}`)).status).toBe(404);
  });

  it('only reads', async () => {
    const response = await fetch(`${origin}/images/books/version.txt`, { method: 'POST' });
    expect(response.status).toBe(404);
  });

  it('has nothing to serve when there is no pack', () => {
    const handle = packMiddleware(join(root, 'no-such-pack'), '/images/books/');
    let passedOn = false;
    handle(
      { method: 'GET', url: '/images/books/version.txt' } as never,
      {} as never,
      () => (passedOn = true),
    );
    expect(passedOn).toBe(true);
  });
});

describe('building', () => {
  function site(name: string) {
    const dir = join(root, name);
    mkdirSync(join(dir, 'public'), { recursive: true });
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Site</title>');
    writeFileSync(join(dir, 'public', 'kept.txt'), 'published');
    return dir;
  }

  async function buildSite(dir: string) {
    await build({
      root: dir,
      configFile: false,
      logLevel: 'silent',
      plugins: [localPack(join(root, '.books-pack'), 'books')],
      build: { outDir: join(dir, 'dist') },
    });
    return readdirSync(join(dir, 'dist'), { recursive: true }).map(String);
  }

  it('leaves the pack out of what it publishes', async () => {
    const files = await buildSite(site('clean'));
    expect(files).toContain('kept.txt');
    expect(files.filter((file) => /books|version\.txt|\.bin\.zst/.test(file))).toEqual([]);
  });

  it('refuses to publish a pack left in public/', async () => {
    const dir = site('careless');
    mkdirSync(join(dir, 'public', 'images', 'books'), { recursive: true });
    await expect(buildSite(dir)).rejects.toThrow(/publish the owner's files/);
  });
});
