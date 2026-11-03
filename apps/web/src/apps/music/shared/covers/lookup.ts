/**
 * Finds cover art online for songs without a picture: MusicBrainz and the
 * Cover Art Archive first, then the iTunes catalogue. Only addresses are kept,
 * in the browser, including "nothing found" for a while. Requests go one at a
 * time because MusicBrainz allows one a second.
 */
import { fetchRemote } from '@/system/network/remote';

const CACHE_KEY = 'pepol.music.covers';
const MAX_CACHED = 2000;
const MISS_LIFETIME = 30 * 24 * 60 * 60 * 1000;
const REQUEST_GAP = 1100;

const UNKNOWN = new Set(['', 'unknown album', 'unknown artist']);

export interface CoverQuery {
  title: string;
  artist: string;
  album: string;
}

interface Cached {
  url: string | null;
  at: number;
}

const normalize = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const known = (text: string): boolean => !UNKNOWN.has(text.trim().toLowerCase());

/** Whether two names are the same once punctuation and "(Deluxe)" are ignored. */
export function sameName(a: string, b: string): boolean {
  const left = normalize(a);
  const right = normalize(b);
  return left !== '' && (left === right || left.includes(right) || right.includes(left));
}

/** What identifies a cover: the album if there is one, otherwise the single song. */
export function coverKey(query: CoverQuery): string | null {
  if (!known(query.artist)) return null;
  const name = known(query.album) ? query.album : query.title;
  if (!normalize(name)) return null;
  return `${normalize(query.artist)}|${normalize(name)}`;
}

function readCache(): Record<string, Cached> {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') as unknown;
    return typeof saved === 'object' && saved !== null ? (saved as Record<string, Cached>) : {};
  } catch {
    return {};
  }
}

function writeCache(key: string, url: string | null, now: number): void {
  const cache = readCache();
  cache[key] = { url, at: now };
  const entries = Object.entries(cache);
  const kept =
    entries.length > MAX_CACHED
      ? Object.fromEntries(entries.sort((a, b) => b[1].at - a[1].at).slice(0, MAX_CACHED))
      : cache;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(kept));
  } catch {
    // Without storage the lookup simply runs again next time.
  }
}

/** A cached answer: an address, a remembered miss (null), or undefined to ask. */
export function cachedCover(query: CoverQuery, now = Date.now()): string | null | undefined {
  const key = coverKey(query);
  if (!key) return null;
  const entry = readCache()[key];
  if (!entry) return undefined;
  if (entry.url) return entry.url;
  return now - entry.at < MISS_LIFETIME ? null : undefined;
}

async function getJson(url: string): Promise<unknown> {
  const { response } = await fetchRemote(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`${response.status}`);
  return response.json();
}

interface MbReleaseGroup {
  id: string;
  score?: number;
  title?: string;
  'artist-credit'?: { name?: string; artist?: { name?: string } }[];
}

const quoted = (text: string) => `"${text.replace(/["\\]/g, '\\$&')}"`;

async function fromMusicBrainz(query: CoverQuery): Promise<string | null> {
  const name = known(query.album) ? query.album : query.title;
  const search = `releasegroup:${quoted(name)} AND artist:${quoted(query.artist)}`;
  const data = (await getJson(
    `https://musicbrainz.org/ws/2/release-group/?fmt=json&limit=5&query=${encodeURIComponent(search)}`,
  )) as { 'release-groups'?: MbReleaseGroup[] };
  for (const group of data['release-groups'] ?? []) {
    if ((group.score ?? 0) < 85) continue;
    const artists = (group['artist-credit'] ?? []).map((c) => c.name ?? c.artist?.name ?? '');
    if (!sameName(group.title ?? '', name) || !artists.some((a) => sameName(a, query.artist))) {
      continue;
    }
    const url = `https://coverartarchive.org/release-group/${encodeURIComponent(group.id)}/front-500`;
    // The archive answers with a redirect to the picture, or 404 when it has none.
    const { response } = await fetchRemote(url, { method: 'HEAD' });
    if (response.ok) return url;
  }
  return null;
}

interface ItunesResult {
  artistName?: string;
  collectionName?: string;
  trackName?: string;
  artworkUrl100?: string;
}

async function fromItunes(query: CoverQuery): Promise<string | null> {
  const album = known(query.album);
  const term = `${query.artist} ${album ? query.album : query.title}`;
  const data = (await getJson(
    `https://itunes.apple.com/search?media=music&entity=${album ? 'album' : 'song'}&limit=5&term=${encodeURIComponent(term)}`,
  )) as { results?: ItunesResult[] };
  for (const result of data.results ?? []) {
    const name = album ? result.collectionName : result.trackName;
    if (
      result.artworkUrl100 &&
      sameName(result.artistName ?? '', query.artist) &&
      sameName(name ?? '', album ? query.album : query.title)
    ) {
      return result.artworkUrl100.replace('100x100bb', '600x600bb');
    }
  }
  return null;
}

/** Asks each service in turn. A failed request is not remembered as "no cover". */
export async function searchServices(
  query: CoverQuery,
): Promise<{ url: string | null; sure: boolean }> {
  let sure = true;
  for (const service of [fromMusicBrainz, fromItunes]) {
    try {
      const url = await service(query);
      if (url) return { url, sure: true };
    } catch {
      sure = false;
    }
  }
  return { url: null, sure };
}

const inFlight = new Map<string, Promise<string | null>>();
let chain: Promise<unknown> = Promise.resolve();
let lastRequest = 0;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The address of a cover for `query`, or null. Results are cached, repeat
 * questions share one answer and the services are asked one song at a time.
 */
export function lookupCover(query: CoverQuery): Promise<string | null> {
  const key = coverKey(query);
  if (!key) return Promise.resolve(null);
  const cached = cachedCover(query);
  if (cached !== undefined) return Promise.resolve(cached);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve(null);
  const running = inFlight.get(key);
  if (running) return running;
  const job = chain
    .then(async () => {
      const gap = lastRequest + REQUEST_GAP - Date.now();
      if (gap > 0) await wait(gap);
      lastRequest = Date.now();
      const { url, sure } = await searchServices(query);
      if (url || sure) writeCache(key, url, Date.now());
      return url;
    })
    .finally(() => inFlight.delete(key));
  chain = job.catch(() => null);
  inFlight.set(key, job);
  return job;
}
