import { createSocket } from 'node:dgram';

import { afterEach, describe, expect, it } from 'vitest';

import { buildQuery, buildReply, parseMessage, ResponseCode } from './message.js';
import { parseServer, Resolver } from './resolver.js';

const replyWith = (addresses: string[]) => (query: Uint8Array) =>
  buildReply(parseMessage(query), { addresses, ttl: 120 });

describe('Resolver', () => {
  const sockets: ReturnType<typeof createSocket>[] = [];
  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.close();
  });

  it('answers local overrides without asking upstream', async () => {
    const resolver = new Resolver({
      upstream: 'https://dns.invalid/dns-query',
      hosts: { 'repo.test': ['10.0.0.5'] },
      fetch: () => Promise.reject(new Error('should not be called')),
    });
    const reply = parseMessage(await resolver.resolve(buildQuery(1, 'Repo.Test')));
    expect(reply.answers.map((a) => a.data)).toEqual(['10.0.0.5']);
    expect(resolver.hostnameFor('10.0.0.5')).toBe('Repo.Test');
  });

  it('forwards to a DNS-over-HTTPS upstream and remembers answers', async () => {
    let sent: RequestInit | undefined;
    const resolver = new Resolver({
      upstream: 'https://dns.example/dns-query',
      hosts: {},
      fetch: (_url, init) => {
        sent = init;
        const body = replyWith(['93.184.215.14'])(init?.body as Uint8Array);
        return Promise.resolve(new Response(body, { status: 200 }));
      },
    });
    const reply = parseMessage(await resolver.resolve(buildQuery(2, 'example.com')));
    expect(sent?.method).toBe('POST');
    expect(reply.answers.map((a) => a.data)).toEqual(['93.184.215.14']);
    expect(resolver.hostnameFor('93.184.215.14')).toBe('example.com');
  });

  it('replies SERVFAIL when the upstream fails', async () => {
    const resolver = new Resolver({
      upstream: 'https://dns.example/dns-query',
      hosts: {},
      fetch: () => Promise.resolve(new Response('nope', { status: 502 })),
    });
    const reply = parseMessage(await resolver.resolve(buildQuery(3, 'example.com')));
    expect(reply.id).toBe(3);
    expect(reply.rcode).toBe(ResponseCode.ServFail);
  });

  it('forwards over UDP', async () => {
    const server = createSocket('udp4');
    sockets.push(server);
    server.on('message', (query, from) => {
      server.send(replyWith(['1.2.3.4'])(new Uint8Array(query)), from.port, from.address);
    });
    await new Promise<void>((resolve) => server.bind(0, '127.0.0.1', resolve));
    const resolver = new Resolver({
      upstream: `udp://127.0.0.1:${server.address().port}`,
      hosts: {},
    });
    const reply = parseMessage(await resolver.resolve(buildQuery(4, 'udp.example')));
    expect(reply.answers.map((a) => a.data)).toEqual(['1.2.3.4']);
  });

  it('asks the host’s DNS servers in turn', async () => {
    const silent = createSocket('udp4');
    const answering = createSocket('udp4');
    sockets.push(silent, answering);
    answering.on('message', (query, from) => {
      answering.send(replyWith(['5.6.7.8'])(new Uint8Array(query)), from.port, from.address);
    });
    await new Promise<void>((resolve) => silent.bind(0, '127.0.0.1', resolve));
    await new Promise<void>((resolve) => answering.bind(0, '127.0.0.1', resolve));
    const resolver = new Resolver({
      upstream: 'system',
      hosts: {},
      timeoutMs: 50,
      systemServers: () => [
        `127.0.0.1:${silent.address().port}`,
        `127.0.0.1:${answering.address().port}`,
      ],
    });
    const reply = parseMessage(await resolver.resolve(buildQuery(6, 'system.example')));
    expect(reply.answers.map((a) => a.data)).toEqual(['5.6.7.8']);
  });

  it('times out an unresponsive UDP upstream', async () => {
    const server = createSocket('udp4');
    sockets.push(server);
    await new Promise<void>((resolve) => server.bind(0, '127.0.0.1', resolve));
    const resolver = new Resolver({
      upstream: `udp://127.0.0.1:${server.address().port}`,
      hosts: {},
      timeoutMs: 50,
    });
    const reply = parseMessage(await resolver.resolve(buildQuery(5, 'slow.example')));
    expect(reply.rcode).toBe(ResponseCode.ServFail);
  });
});

describe('parseServer', () => {
  it('reads the forms dns.getServers() returns', () => {
    expect(parseServer('8.8.8.8')).toEqual({ host: '8.8.8.8', port: 53 });
    expect(parseServer('8.8.8.8:5353')).toEqual({ host: '8.8.8.8', port: 5353 });
    expect(parseServer('2001:db8::1')).toEqual({ host: '2001:db8::1', port: 53 });
    expect(parseServer('[2001:db8::1]:5353')).toEqual({ host: '2001:db8::1', port: 5353 });
    expect(parseServer('fe80::1%en0')).toEqual({ host: 'fe80::1%en0', port: 53 });
  });
});
