/**
 * Reading files from other sites (feeds, artwork, audio). Most hosts send
 * CORS headers, so the browser asks them directly; the rest, and plain-HTTP
 * sites that an HTTPS desktop may not load, go through the relay's
 * `/web/fetch`, which passes the file through unchanged.
 */
import { webAccess, type Access } from './web-access';

export class RemoteError extends Error {
  constructor(
    message: string,
    /** The HTTP status, or null when nothing answered. */
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'RemoteError';
  }
}

export interface RemoteOptions {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface Remote {
  response: Response;
  /** Where the file came from after redirects. */
  url: string;
  relayed: boolean;
}

/** Hosts that failed directly once; they go straight to the relay after. */
const relayOnly = new Set<string>();

/** Whether a page served over `pageProtocol` has to ask the relay for `url`. */
export function needsRelay(url: URL, pageProtocol = location.protocol): boolean {
  return (url.protocol === 'http:' && pageProtocol === 'https:') || relayOnly.has(url.host);
}

/** The relay address that serves `url`, or null when there is no relay. */
export function relayedUrl(access: Access, url: string): string | null {
  if (access.mode === 'direct') return null;
  const token = access.token ? `&t=${encodeURIComponent(access.token)}` : '';
  return `${access.files}?url=${encodeURIComponent(url)}${token}`;
}

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

async function viaRelay(url: string, options: RemoteOptions): Promise<Remote> {
  const address = relayedUrl(await webAccess(), url);
  if (!address) throw new RemoteError(`Can’t reach ${new URL(url).host}.`);
  let response: Response;
  try {
    response = await fetch(address, {
      method: options.method ?? 'GET',
      headers: options.headers,
      signal: options.signal,
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch (error) {
    if (isAbort(error)) throw error;
    throw new RemoteError(`Can’t reach ${new URL(url).host}.`);
  }
  // The relay's own failures are JSON; the site's are passed through as they are.
  if (!response.ok && !response.headers.has('x-nimbus-url')) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new RemoteError(
      body?.message ?? `The relay answered ${response.status}.`,
      response.status,
    );
  }
  return { response, url: response.headers.get('x-nimbus-url') ?? url, relayed: true };
}

/**
 * Fetches `url` from its site, falling back to the relay when the browser
 * can't read it directly. Resolves with any HTTP answer from the site (check
 * `response.ok`); rejects with a RemoteError when nothing could be read.
 */
export async function fetchRemote(url: string, options: RemoteOptions = {}): Promise<Remote> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new RemoteError(`“${url}” is not a web address.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new RemoteError(`“${url}” is not a web address.`);
  }
  if (needsRelay(parsed)) return viaRelay(parsed.href, options);
  try {
    const response = await fetch(parsed.href, {
      method: options.method ?? 'GET',
      headers: options.headers,
      signal: options.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    return { response, url: response.url || parsed.href, relayed: false };
  } catch (error) {
    if (isAbort(error)) throw error;
    // A CORS refusal and a network failure look the same from script.
    relayOnly.add(parsed.host);
    return viaRelay(parsed.href, options);
  }
}

/** Forgets which hosts needed the relay (for tests). */
export function resetRemote(): void {
  relayOnly.clear();
}
