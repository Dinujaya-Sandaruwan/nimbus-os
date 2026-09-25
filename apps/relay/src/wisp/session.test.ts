import { createServer, type Server, type Socket } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { connectTcp, ConnectError } from '../net/connect.js';

import {
  CloseReason,
  decodePacket,
  encodePacket,
  StreamType,
  type WispPacket,
} from './protocol.js';
import { WispSession } from './session.js';

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

function echoServer(): Promise<number> {
  const server = createServer((socket: Socket) => {
    socket.on('error', () => undefined);
    socket.on('data', (chunk) => {
      if (chunk.toString() === 'bye') socket.end();
      else socket.write(chunk);
    });
  });
  servers.push(server);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve(typeof address === 'object' && address ? address.port : 0);
    });
  });
}

function harness(options: Partial<ConstructorParameters<typeof WispSession>[1]> = {}) {
  const received: WispPacket[] = [];
  const waiters: (() => void)[] = [];
  const session = new WispSession(
    (bytes) => {
      received.push(decodePacket(bytes));
      for (const wake of waiters.splice(0)) wake();
    },
    {
      connect: (host, port) =>
        connectTcp(host, port, { policy: { allowPrivate: true, blockedPorts: [] } }),
      bufferSize: 4,
      ...options,
    },
  );
  const until = async (predicate: (packets: WispPacket[]) => boolean) => {
    while (!predicate(received)) {
      await new Promise<void>((resolve, reject) => {
        waiters.push(resolve);
        setTimeout(() => reject(new Error(`timed out; got ${JSON.stringify(received)}`)), 2000);
      });
    }
  };
  const send = (packet: WispPacket) => session.handle(encodePacket(packet));
  return { session, received, until, send };
}

const text = (packet: WispPacket | undefined) =>
  packet?.type === 'data' ? new TextDecoder().decode(packet.data) : null;

describe('WispSession', () => {
  it('announces its buffer size', () => {
    const { session, received } = harness();
    session.start();
    expect(received).toEqual([{ type: 'continue', streamId: 0, remaining: 4 }]);
  });

  it('relays data both ways and reports the remote closing', async () => {
    const port = await echoServer();
    const { received, until, send } = harness();
    send({ type: 'connect', streamId: 1, streamType: StreamType.Tcp, port, hostname: '127.0.0.1' });
    // Data sent before the connection is up is queued, not lost.
    send({ type: 'data', streamId: 1, data: new TextEncoder().encode('ping') });
    await until((p) => p.some((x) => text(x) === 'ping'));
    send({ type: 'data', streamId: 1, data: new TextEncoder().encode('bye') });
    await until((p) => p.some((x) => x.type === 'close'));
    expect(received.at(-1)).toEqual({ type: 'close', streamId: 1, reason: CloseReason.Voluntary });
  });

  it('grants more packets after half the window is used', async () => {
    const port = await echoServer();
    const { until, send } = harness();
    send({ type: 'connect', streamId: 1, streamType: StreamType.Tcp, port, hostname: '127.0.0.1' });
    send({ type: 'data', streamId: 1, data: Uint8Array.of(1) });
    send({ type: 'data', streamId: 1, data: Uint8Array.of(2) });
    await until((p) => p.some((x) => x.type === 'continue' && x.streamId === 1));
  });

  it('closes streams whose destination is refused by policy', async () => {
    const { until, send, received } = harness({
      connect: () => Promise.reject(new ConnectError('nope', 'blocked')),
    });
    send({
      type: 'connect',
      streamId: 5,
      streamType: StreamType.Tcp,
      port: 80,
      hostname: '10.0.0.1',
    });
    await until((p) => p.length > 0);
    expect(received[0]).toEqual({ type: 'close', streamId: 5, reason: CloseReason.Blocked });
  });

  it('rejects UDP streams, too many streams and reused ids', async () => {
    const port = await echoServer();
    const { send, received, session } = harness({ maxStreams: 1 });
    const tcp = (streamId: number) =>
      send({ type: 'connect', streamId, streamType: StreamType.Tcp, port, hostname: '127.0.0.1' });
    send({
      type: 'connect',
      streamId: 1,
      streamType: StreamType.Udp,
      port: 53,
      hostname: '1.1.1.1',
    });
    tcp(2);
    tcp(3);
    // Reusing a live id is a client bug; the stream is closed.
    tcp(2);
    expect(received).toEqual([
      { type: 'close', streamId: 1, reason: CloseReason.InvalidInfo },
      { type: 'close', streamId: 3, reason: CloseReason.Throttled },
      { type: 'close', streamId: 2, reason: CloseReason.InvalidInfo },
    ]);
    expect(session.streamCount).toBe(0);
    session.end();
  });

  it('closes the socket when the client closes the stream', async () => {
    let remoteClosed: () => void = () => undefined;
    const closed = new Promise<void>((resolve) => (remoteClosed = resolve));
    const server = createServer((socket) => {
      socket.on('error', () => undefined);
      socket.on('close', remoteClosed);
      socket.write('hi');
    });
    servers.push(server);
    const port = await new Promise<number>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        resolve(typeof address === 'object' && address ? address.port : 0);
      });
    });
    const { send, until, received } = harness();
    send({ type: 'connect', streamId: 1, streamType: StreamType.Tcp, port, hostname: '127.0.0.1' });
    await until((p) => p.some((x) => text(x) === 'hi'));
    send({ type: 'close', streamId: 1, reason: CloseReason.Voluntary });
    await closed;
    // The relay does not answer a client's CLOSE with another CLOSE.
    expect(received.filter((x) => x.type === 'close')).toEqual([]);
  });
});
