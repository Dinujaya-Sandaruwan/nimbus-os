/**
 * Reading shows' feeds, with the last copy of each kept in IndexedDB so
 * shows open at once (and offline) while a fresh copy loads.
 */
import { del, get, set } from 'idb-keyval';

import { fetchRemote, RemoteError } from '@/system/network/remote';

import { parseFeed } from '../feeds/parse';
import type { Feed } from '../feeds/types';
import { untilAborted } from '../shared-request';

export interface CachedFeed {
  feed: Feed;
  /** When it was read (ms). */
  fetched: number;
}

/** How long a copy counts as fresh unless a reload is asked for. */
export const FRESH_MS = 15 * 60_000;

const memory = new Map<string, CachedFeed>();
const loading = new Map<string, Promise<CachedFeed>>();
const storeKey = (url: string) => `nimbus.podcasts.feed:${url}`;

/** The saved copy of a feed, if there is one. */
export async function cachedFeed(url: string): Promise<CachedFeed | undefined> {
  const hit = memory.get(url);
  if (hit) return hit;
  try {
    const saved = await get<CachedFeed>(storeKey(url));
    if (saved) memory.set(url, saved);
    return saved;
  } catch {
    return undefined;
  }
}

/** The copy in memory, for drawing without waiting. */
export function feedInMemory(url: string): CachedFeed | undefined {
  return memory.get(url);
}

/** Decodes feed bytes in the character set the server or the XML declares. */
export function decodeFeed(bytes: ArrayBuffer, contentType: string | null): string {
  const head = new TextDecoder('ascii').decode(bytes.slice(0, 200));
  const declared =
    /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ??
    /<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(head)?.[1] ??
    'utf-8';
  try {
    return new TextDecoder(declared).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

async function download(url: string): Promise<CachedFeed> {
  const { response } = await fetchRemote(url, {
    headers: { accept: 'application/rss+xml, application/xml;q=0.9, */*;q=0.8' },
  });
  if (!response.ok) {
    throw new RemoteError(
      response.status === 404
        ? 'There is no feed at this address any more.'
        : `The feed’s site answered ${response.status}.`,
      response.status,
    );
  }
  const text = decodeFeed(await response.arrayBuffer(), response.headers.get('content-type'));
  const cached = { feed: parseFeed(text, url), fetched: Date.now() };
  memory.set(url, cached);
  void set(storeKey(url), cached).catch(() => undefined);
  return cached;
}

/**
 * The feed at `url`: the saved copy when it is fresh, otherwise read
 * again. Requests for the same feed at the same time share one read.
 */
export async function loadFeed(
  url: string,
  options: { force?: boolean; maxAge?: number; signal?: AbortSignal } = {},
): Promise<Feed> {
  if (!options.force) {
    const cached = await cachedFeed(url);
    if (cached && Date.now() - cached.fetched < (options.maxAge ?? FRESH_MS)) return cached.feed;
  }
  let pending = loading.get(url);
  if (!pending) {
    // Shared, so one caller giving up does not cancel it for the others.
    pending = download(url).finally(() => loading.delete(url));
    loading.set(url, pending);
  }
  return (await untilAborted(pending, options.signal)).feed;
}

/** Forgets the saved copy of a feed (when a show is unfollowed). */
export async function forgetFeed(url: string): Promise<void> {
  memory.delete(url);
  await del(storeKey(url)).catch(() => undefined);
}

/** Forgets feeds held in memory (for tests). */
export function clearFeedMemory(): void {
  memory.clear();
  loading.clear();
}
