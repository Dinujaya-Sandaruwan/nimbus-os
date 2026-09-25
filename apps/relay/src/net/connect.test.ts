import { createServer, type Server, type Socket } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { connectTcp, ConnectError } from './connect.js';

const servers: Server[] = [];

function listen(onSocket: (socket: Socket) => void): Promise<number> {
  const server = createServer((socket) => {
    socket.on('error', () => undefined);
    onSocket(socket);
  });
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve(typeof address === 'object' && address ? address.port : 0);
    });
  });
}

function readAll(socket: Socket): Promise<string> {
  return new Promise((resolve) => {
    let text = '';
    socket.on('data', (chunk: Buffer) => (text += chunk.toString()));
    socket.on('end', () => resolve(text));
    socket.resume();
  });
}

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

const open = { allowPrivate: true, blockedPorts: [] };

describe('connectTcp', () => {
  it('connects directly when allowed', async () => {
    const port = await listen((socket) => socket.end('hello'));
    const socket = await connectTcp('127.0.0.1', port, { policy: open });
    expect(await readAll(socket)).toBe('hello');
  });

  it('refuses private addresses by default', async () => {
    await expect(
      connectTcp('127.0.0.1', 80, { policy: { allowPrivate: false, blockedPorts: [] } }),
    ).rejects.toMatchObject({ kind: 'blocked' });
  });

  it('reports refused connections', async () => {
    const port = await listen(() => undefined);
    await new Promise<void>((resolve) => servers.pop()?.close(() => resolve()));
    const error = await connectTcp('127.0.0.1', port, { policy: open }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConnectError);
    expect((error as ConnectError).kind).toBe('refused');
  });

  it('tunnels public destinations through an upstream proxy by name', async () => {
    let request = '';
    const proxyPort = await listen((socket) => {
      socket.once('data', (chunk: Buffer) => {
        request = chunk.toString();
        // The reply and the first tunnelled bytes arrive together.
        socket.end('HTTP/1.1 200 Connection established\r\n\r\ntunnelled');
      });
    });
    const socket = await connectTcp('93.184.215.14', 443, {
      policy: { allowPrivate: false, blockedPorts: [] },
      upstreamProxy: new URL(`http://user:pa%20ss@127.0.0.1:${proxyPort}`),
      hostnameFor: (ip) => (ip === '93.184.215.14' ? 'example.com' : undefined),
    });
    expect(await readAll(socket)).toBe('tunnelled');
    expect(request).toMatch(/^CONNECT example\.com:443 HTTP\/1\.1\r\n/);
    expect(request).toContain(`Proxy-Authorization: Basic ${btoa('user:pa ss')}`);
  });

  it('reports proxy denials as blocked', async () => {
    const proxyPort = await listen((socket) => {
      socket.once('data', () => socket.end('HTTP/1.1 403 Forbidden\r\n\r\n'));
    });
    await expect(
      connectTcp('93.184.215.14', 80, {
        policy: { allowPrivate: false, blockedPorts: [] },
        upstreamProxy: new URL(`http://127.0.0.1:${proxyPort}`),
      }),
    ).rejects.toMatchObject({ kind: 'blocked' });
  });
});
