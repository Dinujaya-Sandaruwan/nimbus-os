import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';

import { WebSocketServer, type WebSocket } from 'ws';

import { createStaticHandler } from './app/static.js';
import type { RelayConfig } from './config.js';
import { DnsFormatError } from './dns/message.js';
import { Resolver } from './dns/resolver.js';
import { connectTcp } from './net/connect.js';
import { createFileProxy } from './web/files.js';
import { createWebProxy } from './web/proxy.js';
import { createTokenIssuer } from './web/token.js';
import { WispSession } from './wisp/session.js';

export interface RelayServer {
  server: Server;
  listen(): Promise<{ host: string; port: number }>;
  close(): Promise<void>;
}

export interface RelayOptions {
  resolver?: Resolver;
  log?: (message: string) => void;
}

/** Where the relay's endpoints live when it also serves the desktop. */
export const RELAY_PREFIX = '/relay';

/**
 * With the desktop served alongside, the relay path a request is for (the
 * prefix removed), or null for one of the desktop's files.
 */
export function relayPath(pathname: string): string | null {
  if (pathname === RELAY_PREFIX) return '/';
  if (pathname.startsWith(`${RELAY_PREFIX}/`)) return pathname.slice(RELAY_PREFIX.length);
  return null;
}

const MAX_DNS_MESSAGE = 4096;
const PING_INTERVAL_MS = 30_000;

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store',
  });
  res.end(payload);
}

function readBody(req: IncomingMessage, limit: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        reject(new DnsFormatError('Message too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
    req.on('error', reject);
  });
}

function fromBase64Url(value: string): Uint8Array {
  return new Uint8Array(Buffer.from(value, 'base64url'));
}

export function createRelayServer(config: RelayConfig, options: RelayOptions = {}): RelayServer {
  const log = options.log ?? (() => undefined);
  const resolver =
    options.resolver ?? new Resolver({ upstream: config.dnsUpstream, hosts: config.hosts });
  const sessions = new Set<WispSession>();

  const originAllowed = (origin: string | undefined) =>
    config.allowedOrigins.length === 0 ||
    (origin !== undefined && config.allowedOrigins.includes(origin));

  const connect = (host: string, port: number) =>
    connectTcp(host, port, {
      policy: { allowPrivate: config.allowPrivate, blockedPorts: config.blockedPorts },
      upstreamProxy: config.upstreamProxy ?? undefined,
      hostnameFor: (address) => resolver.hostnameFor(address),
    });

  // Only an open relay (no origin list) serves pages and files without a token.
  const tokens = config.allowedOrigins.length ? createTokenIssuer() : null;
  const web = config.web ? createWebProxy({ connect, tokens, originAllowed, log }) : null;
  const files = config.web ? createFileProxy({ connect, tokens, originAllowed, log }) : null;

  const cors = (req: IncomingMessage, res: ServerResponse) => {
    const origin = req.headers.origin;
    if (origin && originAllowed(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'origin');
      res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
      res.setHeader('access-control-allow-headers', 'content-type, accept');
      res.setHeader('access-control-max-age', '86400');
    }
  };

  async function handleDns(req: IncomingMessage, res: ServerResponse, url: URL) {
    cors(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    if (!originAllowed(req.headers.origin)) {
      sendJson(res, 403, { error: 'origin_not_allowed' });
      return;
    }
    try {
      let query: Uint8Array;
      if (req.method === 'POST') query = await readBody(req, MAX_DNS_MESSAGE);
      else if (req.method === 'GET') query = fromBase64Url(url.searchParams.get('dns') ?? '');
      else {
        sendJson(res, 405, { error: 'method_not_allowed' });
        return;
      }
      const reply = await resolver.resolve(query);
      res.writeHead(200, {
        'content-type': 'application/dns-message',
        'content-length': reply.length,
        'cache-control': 'no-store',
      });
      res.end(reply);
    } catch (error) {
      if (error instanceof DnsFormatError) sendJson(res, 400, { error: 'bad_dns_message' });
      else {
        log(`dns error: ${String(error)}`);
        sendJson(res, 500, { error: 'dns_failed' });
      }
    }
  }

  const app = config.appDir ? createStaticHandler(config.appDir) : null;

  function handleRequest(req: IncomingMessage, res: ServerResponse): void {
    let url = new URL(req.url ?? '/', 'http://relay.local');
    if (app) {
      const inner = relayPath(url.pathname);
      if (inner === null) {
        app(req, res, url.pathname).catch((error: unknown) => {
          log(`error serving ${url.pathname}: ${String(error)}`);
          if (!res.headersSent) sendJson(res, 500, { error: 'internal' });
          else res.destroy();
        });
        return;
      }
      url = new URL(`${inner}${url.search}`, 'http://relay.local');
    }
    if (req.method === 'GET' && url.pathname === '/healthz') {
      let streams = 0;
      for (const session of sessions) streams += session.streamCount;
      sendJson(res, 200, { status: 'ok', clients: sessions.size, streams });
      return;
    }
    if (url.pathname === '/dns-query') {
      void handleDns(req, res, url);
      return;
    }
    if (files?.handle(req, res, url)) return;
    if (web?.handle(req, res, url)) return;
    sendJson(res, 404, { error: 'not_found' });
  }

  const server = createServer(handleRequest);
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  const alive = new WeakMap<WebSocket, boolean>();

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', 'http://relay.local');
    const reject = (status: number, reason: string) => {
      socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`);
    };
    const pathname = app ? relayPath(url.pathname) : url.pathname;
    if (pathname !== '/wisp' && pathname !== '/wisp/') {
      reject(404, 'Not Found');
      return;
    }
    if (!originAllowed(req.headers.origin)) {
      reject(403, 'Forbidden');
      return;
    }
    if (sessions.size >= config.maxClients) {
      reject(503, 'Service Unavailable');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const peer = req.socket.remoteAddress ?? 'unknown';
    const session = new WispSession(
      (bytes) => {
        if (ws.readyState === ws.OPEN) ws.send(bytes);
      },
      {
        connect,
        maxStreams: config.maxStreamsPerClient,
        bufferedAmount: () => ws.bufferedAmount,
        log: (message) => log(`[${peer}] ${message}`),
      },
    );
    sessions.add(session);
    alive.set(ws, true);
    log(`client connected from ${peer} (${sessions.size} total)`);
    session.start();

    ws.on('message', (data, isBinary) => {
      if (!isBinary) return;
      const buffer = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as ArrayBuffer);
      session.handle(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
    });
    ws.on('pong', () => alive.set(ws, true));
    ws.on('close', () => {
      session.end();
      sessions.delete(session);
      log(`client ${peer} disconnected (${sessions.size} left)`);
    });
    ws.on('error', () => ws.terminate());
  });

  // Drop clients that stopped answering pings (closed laptops, lost networks).
  const pinger = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.get(ws)) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, PING_INTERVAL_MS);
  pinger.unref();

  return {
    server,
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, () => {
          server.off('error', reject);
          const address = server.address();
          const port = typeof address === 'object' && address ? address.port : config.port;
          resolve({ host: config.host, port });
        });
      });
    },
    close() {
      clearInterval(pinger);
      for (const ws of wss.clients) ws.terminate();
      for (const session of sessions) session.end();
      return new Promise((resolve, reject) => {
        wss.close();
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}
