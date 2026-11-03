/**
 * Turns what someone types into the Web app's address bar into something
 * to open: a web address, a file, one of the app's own pages, or a search.
 */

export const SEARCH_URL = 'https://html.duckduckgo.com/html/?q=';

export type Address =
  | { kind: 'web'; url: string }
  | { kind: 'file'; path: string }
  | { kind: 'internal'; page: string }
  | { kind: 'search'; url: string; query: string };

const INTERNAL_PAGES = new Set(['start', 'history']);

function isIPv4(host: string): boolean {
  return /^(\d{1,3})(\.\d{1,3}){3}$/.test(host) && host.split('.').every((n) => Number(n) <= 255);
}

function search(query: string): Address {
  return { kind: 'search', url: `${SEARCH_URL}${encodeURIComponent(query)}`, query };
}

function web(text: string): Address | null {
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname) return null;
    return { kind: 'web', url: url.href };
  } catch {
    return null;
  }
}

/** `home` expands `~/…` paths. */
export function parseAddress(input: string, home = '/root'): Address | null {
  const text = input.trim();
  if (!text) return null;

  const internal = /^(?:pepol|nimbus):(?:\/\/)?([a-z]+)\/?$/i.exec(text);
  if (internal) {
    const page = internal[1]?.toLowerCase() ?? '';
    return INTERNAL_PAGES.has(page) ? { kind: 'internal', page } : search(text);
  }
  if (/^about:(blank|home|newtab)$/i.test(text)) return { kind: 'internal', page: 'start' };

  if (/^file:/i.test(text)) {
    try {
      const url = new URL(text);
      return { kind: 'file', path: decodeURIComponent(url.pathname) || '/' };
    } catch {
      return search(text);
    }
  }
  if (text.startsWith('/')) return { kind: 'file', path: text };
  if (text === '~' || text.startsWith('~/')) {
    return { kind: 'file', path: `${home}${text.slice(1)}` || '/' };
  }

  if (/^https?:\/\//i.test(text)) return web(text) ?? search(text);
  if (/\s/.test(text)) return search(text);

  // Without a scheme: localhost, IP addresses and dotted names are sites.
  const hostEnd = text.search(/[/?#]/);
  const authority = hostEnd === -1 ? text : text.slice(0, hostEnd);
  const host = authority.replace(/:\d{1,5}$/, '').toLowerCase();
  if (host === 'localhost' || isIPv4(host)) return web(`http://${text}`) ?? search(text);
  if (/^[\w-]+(\.[\w-]+)*\.[a-z][a-z\d-]{1,62}$/i.test(host) && !/^\d+(\.\d+)+$/.test(host)) {
    return web(`https://${text}`) ?? search(text);
  }
  return search(text);
}

/** The address as shown in the address bar. */
export function displayAddress(url: string): string {
  if (url.startsWith('pepol:')) return '';
  return url.replace(/^https:\/\//, '').replace(/^([^/?#]+)\/$/, '$1');
}

/** "https://en.wikipedia.org/wiki/X" → "en.wikipedia.org". */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
