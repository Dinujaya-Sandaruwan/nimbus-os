/**
 * Fetches web pages for the browser app. Every hop, redirects included,
 * connects through the relay's own `connect`, so the destination policy
 * (no private addresses, blocked ports) and upstream proxy apply exactly
 * as they do for the Linux guest.
 */
import {
  request as httpRequest,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type RequestOptions,
} from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import { connect as tlsConnect } from 'node:tls';

export type Connect = (host: string, port: number) => Promise<Socket>;

export interface UpstreamRequest {
  method: 'GET' | 'POST' | 'HEAD';
  headers: OutgoingHttpHeaders;
  body?: Buffer;
}

export interface UpstreamResponse {
  response: IncomingMessage;
  /** Where the content finally came from, after redirects. */
  url: URL;
}

export class FetchError extends Error {
  constructor(
    message: string,
    readonly kind: 'blocked' | 'unreachable' | 'timeout' | 'invalid' | 'redirects' | 'insecure',
  ) {
    super(message);
  }
}

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

/** A sentence for the error page instead of a system error code. */
function describeFailure(host: string, error: Error & { kind?: string; code?: string }): string {
  if (error.kind === 'refused' || error.code === 'ECONNREFUSED')
    return `${host} refused the connection.`;
  if (/resolve/i.test(error.message) || error.code === 'ENOTFOUND') {
    return `The server at ${host} could not be found. Check the address for typos.`;
  }
  if (error.code === 'ECONNRESET' || error.code === 'EPIPE')
    return `The connection to ${host} was reset.`;
  if (error.code === 'EHOSTUNREACH' || error.code === 'ENETUNREACH') {
    return `${host} can’t be reached from the relay’s network.`;
  }
  return `The connection to ${host} failed.`;
}

function once(
  url: URL,
  init: UpstreamRequest,
  connect: Connect,
  timeoutMs: number,
): Promise<IncomingMessage> {
  const https = url.protocol === 'https:';
  const port = Number(url.port || (https ? 443 : 80));
  // URL keeps IPv6 hosts in brackets; sockets and SNI want them bare.
  const host = url.hostname.replace(/^\[|\]$/g, '');

  // Connections come from `connect`, so no agent: TLS is added here too.
  const createConnection = (
    _options: unknown,
    done: (error: Error | null, socket: Duplex) => void,
  ): undefined => {
    connect(host, port).then(
      (raw) => {
        if (!https) {
          raw.resume();
          done(null, raw);
          return;
        }
        const secure = tlsConnect({
          socket: raw,
          servername: /^[\d.]+$|:/.test(host) ? undefined : host,
          ALPNProtocols: ['http/1.1'],
        });
        raw.resume();
        done(null, secure);
      },
      (error: unknown) =>
        done(error instanceof Error ? error : new Error(String(error)), undefined as never),
    );
    return undefined;
  };

  return new Promise((resolve, reject) => {
    const options: RequestOptions = {
      method: init.method,
      host,
      port,
      path: `${url.pathname}${url.search}`,
      headers: { ...init.headers, host: url.host },
      createConnection,
    };
    const request = (https ? httpsRequest : httpRequest)(options, resolve);
    request.setTimeout(timeoutMs, () => {
      request.destroy(new FetchError(`${url.host} took too long to respond`, 'timeout'));
    });
    request.on('error', (error: Error & { kind?: string; code?: string }) => {
      if (error instanceof FetchError) reject(error);
      else if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ERR_TLS/.test(error.code ?? '')) {
        reject(new FetchError(`${url.host} does not have a valid certificate.`, 'insecure'));
      } else if (error.kind === 'blocked') reject(new FetchError(error.message, 'blocked'));
      else if (error.kind === 'timeout') {
        reject(new FetchError(`${url.host} took too long to respond.`, 'timeout'));
      } else reject(new FetchError(describeFailure(url.host, error), 'unreachable'));
    });
    request.end(init.body);
  });
}

/**
 * Requests `url`, following up to `maxRedirects` redirects. The final
 * response is returned unread.
 */
export async function fetchUpstream(
  start: URL,
  init: UpstreamRequest,
  options: { connect: Connect; timeoutMs?: number; maxRedirects?: number },
): Promise<UpstreamResponse> {
  const timeoutMs = options.timeoutMs ?? 20_000;
  const maxRedirects = options.maxRedirects ?? 8;
  let url = start;
  let current = init;
  for (let hop = 0; ; hop++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new FetchError(`Only http and https addresses can be opened`, 'invalid');
    }
    if (url.username || url.password) {
      throw new FetchError('Addresses with a user name or password are not supported', 'invalid');
    }
    const response = await once(url, current, options.connect, timeoutMs);
    const location = response.headers.location;
    if (!REDIRECTS.has(response.statusCode ?? 0) || !location) return { response, url };
    response.resume(); // discard the redirect's body
    if (hop >= maxRedirects)
      throw new FetchError('The page redirected too many times', 'redirects');
    try {
      url = new URL(location, url);
    } catch {
      throw new FetchError('The page redirected to an invalid address', 'invalid');
    }
    // 303, and 301/302 after a POST, become a plain GET like browsers do.
    const status = response.statusCode ?? 0;
    if (status === 303 || ((status === 301 || status === 302) && current.method === 'POST')) {
      const { 'content-type': _type, 'content-length': _length, ...headers } = current.headers;
      current = { method: 'GET', headers };
    }
  }
}
