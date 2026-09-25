/**
 * Resolves the guest's DNS queries: local overrides first, then an upstream
 * resolver over UDP or DNS-over-HTTPS. Answers are remembered so a later
 * connection to an address can be traced back to the name that was looked
 * up, which an upstream HTTP proxy needs.
 */
import { createSocket } from 'node:dgram';
import { getServers } from 'node:dns';

import {
  buildReply,
  DnsFormatError,
  parseMessage,
  RecordType,
  ResponseCode,
  type DnsMessage,
} from './message.js';

export interface ResolverOptions {
  /**
   * `system` (the host's own DNS servers, then 1.1.1.1), `udp://host:port`
   * or an `https://` DNS-over-HTTPS URL.
   */
  upstream: string;
  /** Names answered locally, e.g. a package mirror on the local network. */
  hosts: Record<string, string[]>;
  timeoutMs?: number;
  /** Injected for tests. */
  fetch?: typeof fetch;
  /** The host's DNS servers, as `dns.getServers()` lists them; injected for tests. */
  systemServers?: () => string[];
}

interface Server {
  host: string;
  port: number;
}

/** Asked after the host's servers, or instead of them when there are none. */
const FALLBACK_SERVER: Server = { host: '1.1.1.1', port: 53 };
/** Each system server gets this long before the next one is tried. */
const SYSTEM_TRY_MS = 2500;

/**
 * Parses an entry of `dns.getServers()`: `8.8.8.8`, `8.8.8.8:5353`,
 * `2001:db8::1`, `[2001:db8::1]:5353` or a scoped `fe80::1%en0`.
 */
export function parseServer(entry: string): Server {
  const bracketed = /^\[([^\]]+)\](?::(\d+))?$/.exec(entry);
  if (bracketed) return { host: bracketed[1] ?? '', port: Number(bracketed[2] ?? 53) };
  const colons = entry.split(':').length - 1;
  if (colons === 1) {
    const [host = '', port = '53'] = entry.split(':');
    return { host, port: Number(port) };
  }
  return { host: entry, port: 53 };
}

const MAX_REMEMBERED = 10_000;

export class Resolver {
  private readonly names = new Map<string, { name: string; expires: number }>();
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: ResolverOptions) {
    this.timeoutMs = options.timeoutMs ?? 5000;
    this.fetchImpl = options.fetch ?? fetch;
  }

  /** Answers a DNS query message. Never throws for upstream failures. */
  async resolve(query: Uint8Array): Promise<Uint8Array> {
    const message = parseMessage(query);
    const question = message.questions[0];
    if (!question) throw new DnsFormatError('Query has no question');

    const local = this.options.hosts[question.name.toLowerCase()];
    if (local) {
      for (const address of local) this.remember(address, question.name, 300);
      return buildReply(message, { addresses: local, ttl: 300 });
    }

    try {
      const reply = await this.forward(query);
      this.learn(parseMessage(reply), question.name);
      return reply;
    } catch {
      return buildReply(message, { rcode: ResponseCode.ServFail });
    }
  }

  /** The name most recently resolved to `address`, if still fresh. */
  hostnameFor(address: string): string | undefined {
    const entry = this.names.get(address);
    if (!entry) return undefined;
    if (entry.expires < Date.now()) {
      this.names.delete(address);
      return undefined;
    }
    return entry.name;
  }

  private learn(reply: DnsMessage, asked: string): void {
    for (const answer of reply.answers) {
      if (answer.type === RecordType.A || answer.type === RecordType.AAAA) {
        this.remember(answer.data, asked, answer.ttl);
      }
    }
  }

  private remember(address: string, name: string, ttl: number): void {
    // Re-inserting moves the entry to the end, so the oldest is first.
    this.names.delete(address);
    this.names.set(address, { name, expires: Date.now() + Math.max(ttl, 60) * 1000 });
    if (this.names.size > MAX_REMEMBERED) {
      const oldest = this.names.keys().next().value;
      if (oldest !== undefined) this.names.delete(oldest);
    }
  }

  private forward(query: Uint8Array): Promise<Uint8Array> {
    if (this.options.upstream === 'system') return this.forwardSystem(query);
    const upstream = new URL(this.options.upstream);
    if (upstream.protocol === 'udp:') {
      const host = upstream.hostname.replace(/^\[|\]$/g, '');
      return this.forwardUdp(query, { host, port: Number(upstream.port || 53) }, this.timeoutMs);
    }
    return this.forwardHttps(query, upstream);
  }

  /** Asks the host's DNS servers in turn, like any program on the machine would. */
  private async forwardSystem(query: Uint8Array): Promise<Uint8Array> {
    const listed = (this.options.systemServers ?? getServers)().slice(0, 2).map(parseServer);
    const servers = [...listed, FALLBACK_SERVER].filter(
      (server, index, all) =>
        all.findIndex((s) => s.host === server.host && s.port === server.port) === index,
    );
    const perTry = Math.min(this.timeoutMs, SYSTEM_TRY_MS);
    let failure: unknown = new Error('No DNS servers');
    for (const server of servers) {
      try {
        return await this.forwardUdp(query, server, perTry);
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }

  private async forwardHttps(query: Uint8Array, url: URL): Promise<Uint8Array> {
    const response = await this.fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/dns-message', accept: 'application/dns-message' },
      body: query,
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error(`Upstream DNS answered ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }

  private forwardUdp(query: Uint8Array, server: Server, timeoutMs: number): Promise<Uint8Array> {
    const { host, port } = server;
    const socket = createSocket(host.includes(':') ? 'udp6' : 'udp4');
    const id = (query[0] ?? 0) * 256 + (query[1] ?? 0);
    return new Promise<Uint8Array>((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('Upstream DNS timed out'));
      }, timeoutMs);
      socket.on('message', (reply) => {
        // Ignore stray datagrams that do not answer this query.
        if (reply.length < 2 || reply.readUInt16BE(0) !== id) return;
        clearTimeout(timer);
        socket.close();
        resolve(new Uint8Array(reply));
      });
      socket.on('error', (error) => {
        clearTimeout(timer);
        socket.close();
        reject(error);
      });
      socket.send(query, port, host);
    });
  }
}
