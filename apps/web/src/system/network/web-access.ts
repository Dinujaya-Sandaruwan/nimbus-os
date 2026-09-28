/**
 * How apps reach web sites: through the relay's web proxy when there is
 * one (pages are fetched server-side, so sites that refuse to be framed
 * still show in the Web app), otherwise directly.
 */
import { currentRelay } from './endpoints';

export type Access =
  { mode: 'proxy'; web: string; files: string; token: string | null } | { mode: 'direct' };

let cached: { access: Access; until: number } | null = null;
let pending: Promise<Access> | null = null;

async function load(): Promise<Access> {
  const relay = currentRelay();
  if (!relay) return { mode: 'direct' };
  try {
    const response = await fetch(relay.webToken, { credentials: 'omit', cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { token, expires } = (await response.json()) as {
      token: string | null;
      expires: number | null;
    };
    const access: Access = { mode: 'proxy', web: relay.web, files: relay.files, token };
    // Renew a minute early; an open relay's answer holds for an hour.
    cached = { access, until: (expires ?? Date.now() + 3_600_000) - 60_000 };
    return access;
  } catch {
    // No relay (or no web proxy on it): try again in a minute.
    const access: Access = { mode: 'direct' };
    cached = { access, until: Date.now() + 60_000 };
    return access;
  }
}

export function webAccess(): Promise<Access> {
  if (cached && cached.until > Date.now()) return Promise.resolve(cached.access);
  pending ??= load().finally(() => (pending = null));
  return pending;
}

/** What the frame loads for a web address. */
export function frameUrl(access: Access, url: string): string {
  if (access.mode === 'direct') return url;
  const token = access.token ? `&t=${encodeURIComponent(access.token)}` : '';
  return `${access.web}?url=${encodeURIComponent(url)}${token}`;
}
