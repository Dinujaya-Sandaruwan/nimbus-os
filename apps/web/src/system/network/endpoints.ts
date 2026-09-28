/**
 * Where the network relay lives. By default it is served next to the app
 * under `relay/` (the dev server proxies it); `VITE_RELAY_URL` points at a
 * relay elsewhere, and `off` builds the app without networking.
 */

export interface RelayEndpoints {
  /** HTTP(S) base URL of the relay, for display. */
  base: string;
  /** Wisp WebSocket URL in v86's `wisp://` / `wisps://` form. */
  wisp: string;
  /** DNS-over-HTTPS endpoint. */
  dns: string;
  health: string;
  /** Web proxy for the browser app, and where to get its token. */
  web: string;
  webToken: string;
  /** Files for apps, passed through unchanged with CORS headers. */
  files: string;
}

export function relayEndpoints(
  configured: string | undefined,
  pageUrl: string,
  basePath = '/',
): RelayEndpoints | null {
  const value = configured?.trim();
  if (value === 'off') return null;
  const fallback = `${basePath.replace(/\/?$/, '/')}relay/`;
  const base = new URL(value === undefined || value === '' ? fallback : value, pageUrl);
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error(`The relay URL must be http(s): ${base.href}`);
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  return {
    base: base.href,
    // URL refuses to switch between special and custom schemes, so build it.
    wisp: `${base.protocol === 'https:' ? 'wisps' : 'wisp'}://${base.host}${base.pathname}wisp/`,
    dns: new URL('dns-query', base).href,
    health: new URL('healthz', base).href,
    web: new URL('web', base).href,
    webToken: new URL('web/token', base).href,
    files: new URL('web/fetch', base).href,
  };
}

/** The relay for this build and page. */
export function currentRelay(): RelayEndpoints | null {
  return relayEndpoints(
    import.meta.env.VITE_RELAY_URL as string | undefined,
    window.location.href,
    import.meta.env.BASE_URL,
  );
}
