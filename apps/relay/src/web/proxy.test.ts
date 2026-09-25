import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from '../config.js';
import { createRelayServer, type RelayServer } from '../server.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

let upstream: Server;
let origin: string;
let seen: { method: string; url: string; headers: IncomingHttpHeaders; body: string }[];
const relays: RelayServer[] = [];

async function startRelay(env: Record<string, string> = {}): Promise<string> {
  const relay = createRelayServer(
    loadConfig({ RELAY_HOST: '127.0.0.1', RELAY_PORT: '0', RELAY_ALLOW_PRIVATE: '1', ...env }),
  );
  relays.push(relay);
  const { port } = await relay.listen();
  return `http://127.0.0.1:${port}`;
}

const proxied = (relay: string, path: string, extra = '') =>
  `${relay}/web?url=${encodeURIComponent(`${origin}${path}`)}${extra}`;

beforeEach(async () => {
  seen = [];
  upstream = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      seen.push({
        method: req.method ?? '',
        url: req.url ?? '',
        headers: req.headers,
        body: Buffer.concat(chunks).toString(),
      });
      switch (req.url) {
        case '/page':
          res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'content-encoding': 'gzip',
            'set-cookie': 'session=secret',
            'x-frame-options': 'DENY',
            'content-security-policy': "frame-ancestors 'none'",
          });
          res.end(
            gzipSync('<!doctype html><html><head><title>Hi</title></head><body>é</body></html>'),
          );
          return;
        case '/moved':
          res.writeHead(302, { location: '/page' }).end();
          return;
        case '/image.png':
          res.writeHead(200, { 'content-type': 'image/png', 'content-length': PNG.length });
          res.end(PNG);
          return;
        case '/form':
          res.writeHead(303, { location: '/page' }).end();
          return;
        case '/huge':
          res.writeHead(200, { 'content-type': 'text/html' });
          res.end(Buffer.alloc(9 * 1024 * 1024, 0x61));
          return;
        default:
          res.writeHead(404, { 'content-type': 'text/html' }).end('<p>missing</p>');
      }
    });
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const address = upstream.address();
  origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});

afterEach(async () => {
  await Promise.all(relays.splice(0).map((r) => r.close()));
  upstream.close();
});

describe('web proxy', () => {
  it('serves pages sandboxed, decompressed and with the page script', async () => {
    const relay = await startRelay();
    const response = await fetch(proxied(relay, '/page'), { headers: { cookie: 'mine=1' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-security-policy')).toMatch(/^sandbox allow-scripts/);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(response.headers.get('x-frame-options')).toBeNull();
    expect(response.headers.get('x-nimbus-url')).toBe(`${origin}/page`);
    const html = await response.text();
    expect(html).toContain(`<head><base href="${origin}/page">`);
    expect(html).toContain('<title>Hi</title></head><body>é</body>');
    // The relay's own cookies never reach the site.
    expect(seen[0]?.headers.cookie).toBeUndefined();
    expect(seen[0]?.headers['accept-encoding']).toBe('gzip, deflate, br');
  });

  it('follows redirects and reports where the page ended up', async () => {
    const relay = await startRelay();
    const response = await fetch(proxied(relay, '/moved'));
    expect(response.headers.get('x-nimbus-url')).toBe(`${origin}/page`);
    expect(seen.map((r) => r.url)).toEqual(['/moved', '/page']);
  });

  it('passes other content through untouched', async () => {
    const relay = await startRelay();
    const response = await fetch(proxied(relay, '/image.png'));
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PNG);
  });

  it('forwards form posts, then follows a 303 with a GET', async () => {
    const relay = await startRelay();
    const response = await fetch(proxied(relay, '/form'), {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'q=nimbus',
    });
    expect(response.status).toBe(200);
    expect(seen[0]).toMatchObject({ method: 'POST', body: 'q=nimbus' });
    expect(seen[0]?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(seen[1]).toMatchObject({ method: 'GET', url: '/page', body: '' });
  });

  it('keeps the status of error pages from the site', async () => {
    const relay = await startRelay();
    const response = await fetch(proxied(relay, '/nothing'));
    expect(response.status).toBe(404);
    expect(await response.text()).toContain('<p>missing</p>');
  });

  it('refuses private addresses unless allowed', async () => {
    const relay = await startRelay({ RELAY_ALLOW_PRIVATE: '0' });
    const response = await fetch(proxied(relay, '/page'));
    expect(response.status).toBe(403);
    expect(response.headers.get('content-security-policy')).toMatch(/^sandbox/);
    expect(await response.text()).toContain('This address is blocked');
    expect(seen).toHaveLength(0);
  });

  it('rejects addresses that are not web pages', async () => {
    const relay = await startRelay();
    const bad = await fetch(`${relay}/web?url=${encodeURIComponent('file:///etc/passwd')}`);
    expect(bad.status).toBe(400);
    const junk = await fetch(`${relay}/web?url=not%20a%20url`);
    expect(junk.status).toBe(400);
  });

  it('limits the size of pages it rewrites', async () => {
    const relay = await startRelay();
    const response = await fetch(proxied(relay, '/huge'));
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('too large');
  });

  it('needs a token from an allowed origin when origins are restricted', async () => {
    const relay = await startRelay({ RELAY_ALLOWED_ORIGINS: 'http://nimbus.test' });
    expect((await fetch(proxied(relay, '/page'))).status).toBe(403);

    const refused = await fetch(`${relay}/web/token`, { headers: { origin: 'http://evil.test' } });
    expect(refused.status).toBe(403);

    const granted = await fetch(`${relay}/web/token`, {
      headers: { origin: 'http://nimbus.test' },
    });
    expect(granted.headers.get('access-control-allow-origin')).toBe('http://nimbus.test');
    const { token } = (await granted.json()) as { token: string };
    const response = await fetch(proxied(relay, '/page', `&t=${encodeURIComponent(token)}`));
    expect(response.status).toBe(200);
  });

  it('tells an open relay that no token is needed', async () => {
    const relay = await startRelay();
    const response = await fetch(`${relay}/web/token`);
    expect(await response.json()).toEqual({ token: null, expires: null });
  });

  it('can be turned off', async () => {
    const relay = await startRelay({ RELAY_WEB: '0' });
    expect((await fetch(proxied(relay, '/page'))).status).toBe(404);
  });
});

describe('web proxy errors', () => {
  afterEach(async () => {
    await Promise.all(relays.splice(0).map((r) => r.close()));
  });

  it('explains refused connections and unknown hosts in plain words', async () => {
    const relay = await startRelay();
    const refused = await fetch(`${relay}/web?url=${encodeURIComponent('http://127.0.0.1:1/')}`);
    expect(refused.status).toBe(502);
    expect(await refused.text()).toContain('127.0.0.1:1 refused the connection.');
    const unknown = await fetch(
      `${relay}/web?url=${encodeURIComponent('http://no-such-host.invalid/')}`,
    );
    expect(await unknown.text()).toContain('could not be found');
  });
});
