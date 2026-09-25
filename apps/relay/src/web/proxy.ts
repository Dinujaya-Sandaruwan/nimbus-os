/**
 * The web proxy behind the browser app: `GET|POST /web?url=…` fetches a
 * page and serves it for a sandboxed frame, and `GET /web/token` hands
 * allowed origins a token to use it.
 *
 * Everything served here carries `Content-Security-Policy: sandbox`, so
 * pages run in an opaque origin even if opened directly: they can never
 * read the relay's (or the desktop's) cookies or storage. Cookies are not
 * forwarded in either direction.
 */
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  OutgoingHttpHeaders,
  ServerResponse,
} from 'node:http';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import type { Readable } from 'node:stream';

import { fetchUpstream, FetchError, type Connect } from './fetch.js';
import { errorPage, injectIntoHtml } from './rewrite.js';
import type { TokenIssuer } from './token.js';

export interface WebProxyOptions {
  connect: Connect;
  /** Required tokens, or null to serve anyone (no allowed origins set). */
  tokens: TokenIssuer | null;
  originAllowed: (origin: string | undefined) => boolean;
  log?: (message: string) => void;
  timeoutMs?: number;
  maxHtmlBytes?: number;
  maxBodyBytes?: number;
  maxFormBytes?: number;
  maxConcurrent?: number;
}

export const SANDBOX = 'sandbox allow-scripts allow-forms allow-popups allow-modals';

const FORWARDED_REQUEST = ['accept', 'accept-language', 'user-agent', 'range', 'content-type'];
const FORWARDED_RESPONSE = [
  'content-type',
  'content-length',
  'content-encoding',
  'content-range',
  'accept-ranges',
  'last-modified',
  'etag',
  'cache-control',
  'expires',
];
const ERROR_STATUS: Record<FetchError['kind'], number> = {
  blocked: 403,
  invalid: 400,
  timeout: 504,
  unreachable: 502,
  redirects: 508,
  insecure: 502,
};
const ERROR_TITLES: Record<FetchError['kind'], string> = {
  blocked: 'This address is blocked',
  invalid: 'This address can’t be opened',
  timeout: 'The site took too long to respond',
  unreachable: 'The site can’t be reached',
  redirects: 'The page isn’t redirecting properly',
  insecure: 'The connection isn’t secure',
};

function isHtml(headers: IncomingHttpHeaders): boolean {
  return /^\s*(text\/html|application\/xhtml\+xml)/i.test(headers['content-type'] ?? '');
}

function decoded(body: IncomingMessage): Readable | null {
  const encoding = (body.headers['content-encoding'] ?? 'identity').trim().toLowerCase();
  if (encoding === 'identity' || encoding === '') return body;
  if (encoding === 'gzip' || encoding === 'x-gzip') return body.pipe(createGunzip());
  if (encoding === 'deflate') return body.pipe(createInflate());
  if (encoding === 'br') return body.pipe(createBrotliDecompress());
  return null;
}

class TooLarge extends Error {}

function collect(stream: Readable, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        stream.destroy();
        reject(new TooLarge());
        return;
      }
      chunks.push(chunk);
    });
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

export function createWebProxy(options: WebProxyOptions) {
  const log = options.log ?? (() => undefined);
  const maxHtml = options.maxHtmlBytes ?? 8 * 1024 * 1024;
  const maxBody = options.maxBodyBytes ?? 64 * 1024 * 1024;
  const maxForm = options.maxFormBytes ?? 1024 * 1024;
  const maxConcurrent = options.maxConcurrent ?? 32;
  let active = 0;

  const baseHeaders = (): OutgoingHttpHeaders => ({
    'content-security-policy': SANDBOX,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  });

  function sendError(
    res: ServerResponse,
    status: number,
    pageUrl: string,
    title: string,
    message: string,
  ) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    const body = errorPage(pageUrl, title, message);
    res.writeHead(status, {
      ...baseHeaders(),
      'content-type': 'text/html; charset=utf-8',
      'content-length': Buffer.byteLength(body),
      'cache-control': 'no-store',
    });
    res.end(body);
  }

  function handleToken(req: IncomingMessage, res: ServerResponse) {
    const origin = req.headers.origin;
    if (!options.originAllowed(origin)) {
      res
        .writeHead(403, { 'content-type': 'application/json' })
        .end('{"error":"origin_not_allowed"}');
      return;
    }
    const payload = JSON.stringify(
      options.tokens ? options.tokens.issue() : { token: null, expires: null },
    );
    const headers: OutgoingHttpHeaders = {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    };
    if (origin) {
      headers['access-control-allow-origin'] = origin;
      headers.vary = 'origin';
    }
    res.writeHead(200, headers).end(payload);
  }

  async function handlePage(req: IncomingMessage, res: ServerResponse, url: URL) {
    const target = url.searchParams.get('url') ?? '';
    const method = req.method === 'POST' ? 'POST' : req.method === 'HEAD' ? 'HEAD' : 'GET';
    if (req.method !== method) {
      res.writeHead(405, { allow: 'GET, HEAD, POST' }).end();
      return;
    }
    if (options.tokens && !options.tokens.verify(url.searchParams.get('t'))) {
      sendError(
        res,
        403,
        target,
        'This page needs to be opened from Nimbus',
        'Reload the page in the Web app to continue.',
      );
      return;
    }
    let upstreamUrl: URL;
    try {
      upstreamUrl = new URL(target);
    } catch {
      sendError(res, 400, target, ERROR_TITLES.invalid, `“${target}” is not a web address.`);
      return;
    }
    if (active >= maxConcurrent) {
      sendError(res, 503, target, 'Too many pages are loading', 'Wait a moment and try again.');
      return;
    }

    active++;
    try {
      const headers: OutgoingHttpHeaders = { 'accept-encoding': 'gzip, deflate, br' };
      for (const name of FORWARDED_REQUEST) {
        const value = req.headers[name];
        if (value !== undefined) headers[name] = value;
      }
      let body: Buffer | undefined;
      if (method === 'POST') {
        try {
          body = await collect(req, maxForm);
        } catch {
          sendError(res, 413, target, 'The form is too large', 'Forms of up to 1 MB can be sent.');
          return;
        }
        headers['content-length'] = body.length;
      }

      const { response, url: finalUrl } = await fetchUpstream(
        upstreamUrl,
        body ? { method, headers, body } : { method, headers },
        {
          connect: options.connect,
          ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
        },
      );
      const status = response.statusCode ?? 502;
      const outHeaders = baseHeaders();
      outHeaders['x-nimbus-url'] = finalUrl.href;

      const html = isHtml(response.headers) && method !== 'HEAD';
      const stream = html ? decoded(response) : null;
      if (html && stream) {
        let page: Buffer;
        try {
          page = await collect(stream, maxHtml);
        } catch (error) {
          if (error instanceof TooLarge) {
            sendError(
              res,
              502,
              finalUrl.href,
              'This page is too large',
              'Pages of up to 8 MB can be shown.',
            );
          } else {
            sendError(
              res,
              502,
              finalUrl.href,
              ERROR_TITLES.unreachable,
              'The page could not be read.',
            );
          }
          return;
        }
        const output = injectIntoHtml(page, finalUrl);
        outHeaders['content-type'] = response.headers['content-type'];
        outHeaders['content-length'] = output.length;
        outHeaders['cache-control'] = 'no-store';
        res.writeHead(status, outHeaders);
        res.end(output);
        return;
      }

      // Anything else (images, text, downloads) passes through unchanged.
      for (const name of FORWARDED_RESPONSE) {
        const value = response.headers[name];
        if (value !== undefined) outHeaders[name] = value;
      }
      res.writeHead(status, outHeaders);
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
        sendError(res, ERROR_STATUS[error.kind], target, ERROR_TITLES[error.kind], error.message);
      } else {
        log(`web proxy error for ${target}: ${String(error)}`);
        sendError(
          res,
          502,
          target,
          ERROR_TITLES.unreachable,
          'Something went wrong loading the page.',
        );
      }
    } finally {
      active--;
    }
  }

  return {
    /** Handles `/web` and `/web/token`; returns false for other paths. */
    handle(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
      if (url.pathname === '/web/token' && req.method === 'GET') {
        handleToken(req, res);
        return true;
      }
      if (url.pathname === '/web' || url.pathname === '/web/') {
        void handlePage(req, res, url);
        return true;
      }
      return false;
    },
  };
}
