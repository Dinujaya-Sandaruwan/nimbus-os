import { createServer, type Server } from 'node:net';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import { loadConfig } from './config.js';
import { buildQuery, parseMessage } from './dns/message.js';
import { createRelayServer, type RelayServer } from './server.js';
import { decodePacket, encodePacket, StreamType, type WispPacket } from './wisp/protocol.js';

let relay: RelayServer;
let base: string;
let echo: Server;
let echoPort: number;

beforeEach(async () => {
  echo = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.pipe(socket);
  });
  echoPort = await new Promise<number>((resolve) => {
    echo.listen(0, '127.0.0.1', () => {
      const address = echo.address();
      resolve(typeof address === 'object' && address ? address.port : 0);
    });
  });
  relay = createRelayServer(
    loadConfig({
      RELAY_HOST: '127.0.0.1',
      RELAY_PORT: '0',
      RELAY_ALLOW_PRIVATE: '1',
      RELAY_HOSTS: 'echo.test=127.0.0.1',
      RELAY_ALLOWED_ORIGINS: 'http://nimbus.test',
    }),
  );
  const { port } = await relay.listen();
  base = `127.0.0.1:${port}`;
});

afterEach(async () => {
  await relay.close();
  echo.close();
});

describe('relay server', () => {
  it('reports health', async () => {
    const response = await fetch(`http://${base}/healthz`);
    expect(await response.json()).toEqual({ status: 'ok', clients: 0, streams: 0 });
  });

  it('answers DNS over HTTPS with POST and GET', async () => {
    const headers = { origin: 'http://nimbus.test', 'content-type': 'application/dns-message' };
    const post = await fetch(`http://${base}/dns-query`, {
      method: 'POST',
      headers,
      body: buildQuery(1, 'echo.test'),
    });
    expect(post.headers.get('access-control-allow-origin')).toBe('http://nimbus.test');
    expect(parseMessage(new Uint8Array(await post.arrayBuffer())).answers[0]?.data).toBe(
      '127.0.0.1',
    );

    const dns = Buffer.from(buildQuery(2, 'echo.test')).toString('base64url');
    const get = await fetch(`http://${base}/dns-query?dns=${dns}`, { headers });
    expect(parseMessage(new Uint8Array(await get.arrayBuffer())).id).toBe(2);
  });

  it('rejects DNS requests from other origins and malformed messages', async () => {
    const other = await fetch(`http://${base}/dns-query`, {
      method: 'POST',
      headers: { origin: 'http://evil.test' },
      body: buildQuery(1, 'echo.test'),
    });
    expect(other.status).toBe(403);
    const bad = await fetch(`http://${base}/dns-query`, {
      method: 'POST',
      headers: { origin: 'http://nimbus.test' },
      body: Uint8Array.of(1, 2, 3),
    });
    expect(bad.status).toBe(400);
  });

  it('refuses WebSockets on other paths and from other origins', async () => {
    const statusOf = (path: string, origin: string) =>
      new Promise<number>((resolve) => {
        const ws = new WebSocket(`ws://${base}${path}`, { origin });
        ws.on('unexpected-response', (_req, res) => resolve(res.statusCode ?? 0));
        ws.on('error', () => undefined);
      });
    expect(await statusOf('/other', 'http://nimbus.test')).toBe(404);
    expect(await statusOf('/wisp/', 'http://evil.test')).toBe(403);
  });

  it('relays a TCP stream over Wisp', async () => {
    const ws = new WebSocket(`ws://${base}/wisp/`, { origin: 'http://nimbus.test' });
    const packets: WispPacket[] = [];
    const next = (predicate: (p: WispPacket) => boolean) =>
      new Promise<WispPacket>((resolve) => {
        const found = packets.find(predicate);
        if (found) {
          resolve(found);
          return;
        }
        const onMessage = () => {
          const match = packets.find(predicate);
          if (match) {
            ws.off('message', onMessage);
            resolve(match);
          }
        };
        ws.on('message', onMessage);
      });
    ws.on('message', (data: Buffer) => packets.push(decodePacket(new Uint8Array(data))));
    await new Promise((resolve) => ws.once('open', resolve));

    expect(await next((p) => p.type === 'continue')).toEqual({
      type: 'continue',
      streamId: 0,
      remaining: 128,
    });
    ws.send(
      encodePacket({
        type: 'connect',
        streamId: 1,
        streamType: StreamType.Tcp,
        port: echoPort,
        hostname: '127.0.0.1',
      }),
    );
    ws.send(encodePacket({ type: 'data', streamId: 1, data: new TextEncoder().encode('hello') }));
    const reply = await next((p) => p.type === 'data');
    expect(reply.type === 'data' && new TextDecoder().decode(reply.data)).toBe('hello');

    const health = (await (await fetch(`http://${base}/healthz`)).json()) as { streams: number };
    expect(health.streams).toBe(1);
    ws.close();
  });
});
