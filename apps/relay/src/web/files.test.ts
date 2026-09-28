import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { gzipSync } from 'node:zlib';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadConfig } from '../config.js';
import { createRelayServer, type RelayServer } from '../server.js';

const FEED = '<?xml version="1.0"?><rss version="2.0"><channel><title>Show</title></channel></rss>';
const AUDIO = Buffer.alloc(4096, 7);

let upstream: Server;
let origin: string;
let seen: { method: string; url: string; headers: IncomingHttpHeaders }[];
const relays: RelayServer[] = [];

async function startRelay(env: Record<string, string> = {}): Promise<string> {
  const relay = createRelayServer(
    loadConfig({ RELAY_HOST: '127.0.0.1', RELAY_PORT: '0', RELAY_ALLOW_PRIVATE: '1', ...env }),
  );
  relays.push(relay);
  const { port } = await relay.listen();
  return `http://127.0.0.1:${port}`;
}

const fetched = (relay: string, path: string, extra = '') =>
  `${relay}/web/fetch?url=${encodeURIComponent(`${origin}${path}`)}${extra}`;

beforeEach(async () => {
  seen = [];
  upstream = createServer((req, res) => {
    seen.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers });
    switch (req.url) {
      case '/feed.xml':
        res.writeHead(200, {
          'content-type': 'application/rss+xml',
          'content-encoding': 'gzip',
          'set-cookie': 'session=secret',
        });
        res.end(gzipSync(FEED));
        return;
      case '/moved':
        res.writeHead(301, { location: '/feed.xml' }).end();
        return;
      case '/page.html':
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<head><title>Page</title></head>');
        return;
      case '/episode.mp3': {
        const range = /bytes=(\d+)-(\d+)/.exec(req.headers.range ?? '');
        if (range) {
          const [start, end] = [Number(range[1]), Number(range[2])];
          res.writeHead(206, {
            'content-type': 'audio/mpeg',
            'content-range': `bytes ${start}-${end}/${AUDIO.length}`,
            'content-length': end - start + 1,
          });
          res.end(AUDIO.subarray(start, end + 1));
          return;
        }
        res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': AUDIO.length });
        res.end(AUDIO);
        return;
      }
      default:
        res.writeHead(404, { 'content-type': 'text/plain' }).end('missing');
    }
  });
  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  const address = upstream.address();
  origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});

afterEach(async () => {
  await Promise.all(relays.splice(0).map((r) => r.close()));
  upstream.close();
});

describe('files for apps', () => {
  it('passes files through with CORS headers for the desktop', async () => {
    const relay = await startRelay();
    const response = await fetch(fetched(relay, '/feed.xml'), {
      headers: { origin: 'http://nimbus.test' },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('http://nimbus.test');
    expect(response.headers.get('access-control-expose-headers')).toContain('x-nimbus-url');
    expect(response.headers.get('content-type')).toBe('application/rss+xml');
    expect(response.headers.get('content-security-policy')).toMatch(/^sandbox/);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(await response.text()).toBe(FEED);
  });

  it('leaves HTML as it is instead of rewriting it', async () => {
    const relay = await startRelay();
    const response = await fetch(fetched(relay, '/page.html'));
    expect(await response.text()).toBe('<head><title>Page</title></head>');
  });

  it('follows redirects and reports where the file came from', async () => {
    const relay = await startRelay();
    const response = await fetch(fetched(relay, '/moved'));
    expect(response.headers.get('x-nimbus-url')).toBe(`${origin}/feed.xml`);
    expect(seen.map((r) => r.url)).toEqual(['/moved', '/feed.xml']);
  });

  it('forwards ranges and HEAD requests', async () => {
    const relay = await startRelay();
    const part = await fetch(fetched(relay, '/episode.mp3'), { headers: { range: 'bytes=0-9' } });
    expect(part.status).toBe(206);
    expect(part.headers.get('content-range')).toBe(`bytes 0-9/${AUDIO.length}`);
    expect((await part.arrayBuffer()).byteLength).toBe(10);

    const head = await fetch(fetched(relay, '/episode.mp3'), { method: 'HEAD' });
    expect(head.headers.get('content-length')).toBe(String(AUDIO.length));
    expect(seen.at(-1)?.method).toBe('HEAD');
  });

  it('answers preflight requests from allowed origins', async () => {
    const relay = await startRelay({ RELAY_ALLOWED_ORIGINS: 'http://nimbus.test' });
    const response = await fetch(fetched(relay, '/episode.mp3'), {
      method: 'OPTIONS',
      headers: { origin: 'http://nimbus.test' },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('access-control-allow-headers')).toBe('range');
  });

  it('keeps the status of missing files', async () => {
    const relay = await startRelay();
    const response = await fetch(fetched(relay, '/nothing'));
    expect(response.status).toBe(404);
  });

  it('explains failures as JSON the app can read', async () => {
    const relay = await startRelay({ RELAY_ALLOW_PRIVATE: '0' });
    const blocked = await fetch(fetched(relay, '/feed.xml'), {
      headers: { origin: 'http://nimbus.test' },
    });
    expect(blocked.status).toBe(403);
    expect(blocked.headers.get('access-control-allow-origin')).toBe('http://nimbus.test');
    expect(await blocked.json()).toMatchObject({ error: 'blocked' });
    expect(seen).toHaveLength(0);

    const junk = await fetch(`${relay}/web/fetch?url=not%20a%20url`);
    expect(junk.status).toBe(400);
    expect(await junk.json()).toMatchObject({ error: 'invalid' });
  });

  it('needs a token and an allowed origin when origins are restricted', async () => {
    const relay = await startRelay({ RELAY_ALLOWED_ORIGINS: 'http://nimbus.test' });
    const headers = { origin: 'http://nimbus.test' };
    expect((await fetch(fetched(relay, '/feed.xml'), { headers })).status).toBe(403);

    const granted = await fetch(`${relay}/web/token`, { headers });
    const { token } = (await granted.json()) as { token: string };
    const withToken = `&t=${encodeURIComponent(token)}`;
    expect((await fetch(fetched(relay, '/feed.xml', withToken), { headers })).status).toBe(200);

    const other = await fetch(fetched(relay, '/feed.xml', withToken), {
      headers: { origin: 'http://evil.test' },
    });
    expect(other.status).toBe(403);
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('is turned off along with the web proxy', async () => {
    const relay = await startRelay({ RELAY_WEB: '0' });
    expect((await fetch(fetched(relay, '/feed.xml'))).status).toBe(404);
  });
});
