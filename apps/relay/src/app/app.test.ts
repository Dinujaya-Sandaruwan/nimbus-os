import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import { loadConfig } from '../config.js';
import { createRelayServer, relayPath, type RelayServer } from '../server.js';

let dir: string;
let relay: RelayServer;
let base: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nimbus-app-'));
  await mkdir(join(dir, 'assets'));
  await mkdir(join(dir, 'images', 'rootfs'), { recursive: true });
  await writeFile(join(dir, 'index.html'), '<!doctype html><title>Nimbus</title>');
  await writeFile(join(dir, 'assets', 'index-abc.js'), 'console.log(1)');
  await writeFile(join(dir, 'images', 'manifest.json'), '{"format":1}');
  await writeFile(join(dir, 'images', 'rootfs', '0a1b.bin.zst'), Buffer.from([1, 2, 3]));
  await writeFile(join(tmpdir(), 'nimbus-secret.txt'), 'secret');
  relay = createRelayServer(
    loadConfig({ RELAY_HOST: '127.0.0.1', RELAY_PORT: '0', RELAY_APP_DIR: dir }),
  );
  const { port } = await relay.listen();
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await relay.close();
  await rm(dir, { recursive: true, force: true });
  await rm(join(tmpdir(), 'nimbus-secret.txt'), { force: true });
});

/** A request with the path sent exactly as given (fetch would normalise it). */
function raw(path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    get(`${base}${path}`, (res) => {
      let body = '';
      res.on('data', (chunk: Buffer) => (body += chunk.toString()));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    }).on('error', reject);
  });
}

describe('relayPath', () => {
  it('strips the relay prefix and leaves other paths to the app', () => {
    expect(relayPath('/relay/wisp/')).toBe('/wisp/');
    expect(relayPath('/relay')).toBe('/');
    expect(relayPath('/relayed')).toBeNull();
    expect(relayPath('/index.html')).toBeNull();
  });
});

describe('serving the desktop', () => {
  it('serves the page with the security policy', async () => {
    const response = await fetch(`${base}/`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('content-security-policy')).toMatch(
      /script-src 'self' 'wasm-unsafe-eval'/,
    );
    expect(response.headers.get('cache-control')).toBe('no-cache');
    expect(await response.text()).toContain('<title>Nimbus</title>');
  });

  it('serves assets and image files with long-lived caching', async () => {
    const script = await fetch(`${base}/assets/index-abc.js`);
    expect(script.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(script.headers.get('cache-control')).toMatch(/immutable/);
    const blob = await fetch(`${base}/images/rootfs/0a1b.bin.zst`);
    expect([...new Uint8Array(await blob.arrayBuffer())]).toEqual([1, 2, 3]);
    const manifest = await fetch(`${base}/images/manifest.json`);
    expect(await manifest.json()).toEqual({ format: 1 });
  });

  it('answers missing files with 404, never with the page', async () => {
    const response = await fetch(`${base}/images/missing.json`);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Not found');
  });

  it('refuses paths outside the folder', async () => {
    const escaped = await raw('/..%2f..%2f..%2f..%2fnimbus-secret.txt');
    expect(escaped.status).toBe(400);
    expect(escaped.body).not.toContain('secret');
    const dotted = await raw('/../nimbus-secret.txt');
    expect(dotted.body).not.toContain('secret');
  });

  it('answers revalidation with 304 and HEAD without a body', async () => {
    const first = await fetch(`${base}/images/manifest.json`);
    const modified = first.headers.get('last-modified') ?? '';
    const again = await fetch(`${base}/images/manifest.json`, {
      headers: { 'if-modified-since': modified },
    });
    expect(again.status).toBe(304);
    const head = await fetch(`${base}/assets/index-abc.js`, { method: 'HEAD' });
    expect(head.headers.get('content-length')).toBe('14');
    expect(await head.text()).toBe('');
  });

  it('keeps the relay under /relay/', async () => {
    const health = await fetch(`${base}/relay/healthz`);
    expect(await health.json()).toMatchObject({ status: 'ok' });
    const token = await fetch(`${base}/relay/web/token`);
    expect(await token.json()).toEqual({ token: null, expires: null });
    expect((await fetch(`${base}/healthz`)).status).toBe(404);
  });

  it('accepts Wisp connections under /relay/ only', async () => {
    const open = (path: string) =>
      new Promise<boolean>((resolve) => {
        const ws = new WebSocket(`${base.replace('http', 'ws')}${path}`);
        ws.on('open', () => {
          ws.close();
          resolve(true);
        });
        ws.on('error', () => resolve(false));
      });
    expect(await open('/relay/wisp/')).toBe(true);
    expect(await open('/wisp/')).toBe(false);
  });
});
