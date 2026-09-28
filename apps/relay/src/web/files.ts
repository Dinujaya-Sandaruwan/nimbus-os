/**
 * Files for apps: `GET|HEAD /web/fetch?url=…` fetches something (a feed,
 * an audio file) and hands it to the desktop as-is, readable from script.
 * Many sites send no CORS headers, so apps could not read them directly.
 *
 * Only allowed origins get CORS headers, and restricted relays want the
 * same token as the web proxy. Responses still carry
 * `Content-Security-Policy: sandbox`, so HTML opened from here directly
 * can never run with the relay's origin.
 */
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from 'node:http';

import { fetchUpstream, FetchError, type Connect } from './fetch.js';
import { SANDBOX } from './proxy.js';
import type { TokenIssuer } from './token.js';

export interface FileProxyOptions {
  connect: Connect;
  /** Required tokens, or null to serve anyone (no allowed origins set). */
  tokens: TokenIssuer | null;
  originAllowed: (origin: string | undefined) => boolean;
  log?: (message: string) => void;
  timeoutMs?: number;
  /** Largest body passed through; podcast episodes run to hundreds of MB. */
  maxBodyBytes?: number;
  maxConcurrent?: number;
}

const FORWARDED_REQUEST = ['accept', 'accept-language', 'user-agent', 'range'];
const FORWARDED_RESPONSE = [
  'content-type',
  'content-length',
  'content-encoding',
  'content-range',
  'accept-ranges',
  'last-modified',
  'etag',
];
/** Headers script may read besides the CORS-safelisted ones. */
const EXPOSED = ['x-nimbus-url', 'content-length', 'content-range', 'accept-ranges', 'etag'];

const ERROR_STATUS: Record<FetchError['kind'], number> = {
  blocked: 403,
  invalid: 400,
  timeout: 504,
  unreachable: 502,
  redirects: 508,
  insecure: 502,
};

export function createFileProxy(options: FileProxyOptions) {
  const log = options.log ?? (() => undefined);
  const maxBody = options.maxBodyBytes ?? 2 * 1024 * 1024 * 1024;
  const maxConcurrent = options.maxConcurrent ?? 16;
  let active = 0;

  function corsHeaders(req: IncomingMessage): OutgoingHttpHeaders {
    const origin = req.headers.origin;
    if (!origin || !options.originAllowed(origin)) return {};
    return {
      'access-control-allow-origin': origin,
      'access-control-expose-headers': EXPOSED.join(', '),
      vary: 'origin',
    };
  }

  function sendError(
    req: IncomingMessage,
    res: ServerResponse,
    status: number,
    error: string,
    message: string,
  ) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const body = JSON.stringify({ error, message });
    res.writeHead(status, {
      ...corsHeaders(req),
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(body),
      'cache-control': 'no-store',
    });
    res.end(body);
  }

  async function handleFetch(req: IncomingMessage, res: ServerResponse, url: URL) {
    if (req.method === 'OPTIONS') {
      const headers = corsHeaders(req);
      if (headers['access-control-allow-origin']) {
        headers['access-control-allow-methods'] = 'GET, HEAD';
        headers['access-control-allow-headers'] = 'range';
        headers['access-control-max-age'] = '86400';
      }
      res.writeHead(204, headers).end();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD, OPTIONS' }).end();
      return;
    }
    const method = req.method;
    if (req.headers.origin !== undefined && !options.originAllowed(req.headers.origin)) {
      sendError(req, res, 403, 'origin_not_allowed', 'This relay does not serve that site.');
      return;
    }
    if (options.tokens && !options.tokens.verify(url.searchParams.get('t'))) {
      sendError(req, res, 403, 'token', 'Files need to be requested from Nimbus.');
      return;
    }
    const target = url.searchParams.get('url') ?? '';
    let upstreamUrl: URL;
    try {
      upstreamUrl = new URL(target);
    } catch {
      sendError(req, res, 400, 'invalid', `“${target}” is not a web address.`);
      return;
    }
    if (active >= maxConcurrent) {
      sendError(req, res, 503, 'busy', 'Too many files are loading. Try again in a moment.');
      return;
    }

    active++;
    try {
      const headers: OutgoingHttpHeaders = { 'accept-encoding': 'gzip, deflate, br' };
      for (const name of FORWARDED_REQUEST) {
        const value = req.headers[name];
        if (value !== undefined) headers[name] = value;
      }
      const { response, url: finalUrl } = await fetchUpstream(
        upstreamUrl,
        { method, headers },
        {
          connect: options.connect,
          ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
        },
      );
      const length = Number(response.headers['content-length']);
      if (length > maxBody) {
        response.destroy();
        sendError(req, res, 502, 'too_large', 'The file is too large to fetch.');
        return;
      }
      const outHeaders: OutgoingHttpHeaders = {
        ...corsHeaders(req),
        'content-security-policy': SANDBOX,
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
        'cache-control': 'no-store',
        'x-nimbus-url': finalUrl.href,
      };
      for (const name of FORWARDED_RESPONSE) {
        const value = response.headers[name];
        if (value !== undefined) outHeaders[name] = value;
      }
      res.writeHead(response.statusCode ?? 502, outHeaders);
      if (method === 'HEAD') {
        response.resume();
        res.end();
        return;
      }
      let sent = 0;
      response.on('data', (chunk: Buffer) => {
        sent += chunk.length;
        if (sent > maxBody) {
          response.destroy();
          res.destroy();
        }
      });
      response.pipe(res);
      await new Promise<void>((resolve) => {
        res.on('close', () => {
          response.destroy();
          resolve();
        });
      });
    } catch (error) {
      if (error instanceof FetchError) {
        sendError(req, res, ERROR_STATUS[error.kind], error.kind, error.message);
      } else {
        log(`file fetch error for ${target}: ${String(error)}`);
        sendError(req, res, 502, 'unreachable', 'Something went wrong fetching the file.');
      }
    } finally {
      active--;
    }
  }

  return {
    /** Handles `/web/fetch`; returns false for other paths. */
    handle(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
      if (url.pathname !== '/web/fetch') return false;
      void handleFetch(req, res, url);
      return true;
    },
  };
}
