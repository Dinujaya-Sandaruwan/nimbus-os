import { createSocket } from 'node:dgram';

import { afterEach, describe, expect, it } from 'vitest';

import { buildQuery, buildReply, parseMessage, ResponseCode } from './message.js';
import { Resolver } from './resolver.js';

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
