/**
 * Finding podcasts: Apple's public directory (the iTunes Search API and
 * its top-podcast charts), which lists almost every show and answers
 * browsers directly. Shows are listened to from their own RSS feeds;
 * the directory only says where those feeds are.
 */
import { fetchRemote, RemoteError } from '@/system/network/remote';

import { untilAborted } from '../shared-request';

/** A show as the directory lists it. */
export interface DirectoryShow {
  /** Apple's id for the show. */
  id: string;
  title: string;
  author: string;
  artwork?: string;
  /** Unknown for chart entries until looked up. */
  feedUrl?: string;
  genre?: string;
  summary?: string;
  episodeCount?: number;
  /** When the latest episode came out (ms), if the directory says. */
  updated?: number;
}

export interface Genre {
  id: number;
  name: string;
}

/** Apple's podcast categories, as the charts group them. */
export const GENRES: Genre[] = [
  { id: 1301, name: 'Arts' },
  { id: 1321, name: 'Business' },
  { id: 1303, name: 'Comedy' },
  { id: 1304, name: 'Education' },
  { id: 1483, name: 'Fiction' },
  { id: 1511, name: 'Government' },
  { id: 1512, name: 'Health & Fitness' },
  { id: 1487, name: 'History' },
  { id: 1305, name: 'Kids & Family' },
  { id: 1502, name: 'Leisure' },
  { id: 1310, name: 'Music' },
  { id: 1489, name: 'News' },
  { id: 1314, name: 'Religion & Spirituality' },
  { id: 1533, name: 'Science' },
  { id: 1324, name: 'Society & Culture' },
  { id: 1545, name: 'Sports' },
  { id: 1318, name: 'Technology' },
  { id: 1488, name: 'True Crime' },
  { id: 1309, name: 'TV & Film' },
];

const API = 'https://itunes.apple.com';
const TTL_MS = 30 * 60_000;
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

/** The directory's store for the desktop's region ("us", "gb", …). */
export function defaultCountry(language = globalThis.navigator.language): string {
  const region = /[-_]([A-Za-z]{2})\b/.exec(language)?.[1];
  return (region ?? 'us').toLowerCase();
}

/** Apple's artwork addresses name their size; ask for a larger one. */
export function artworkAt(url: string | undefined, size: number): string | undefined {
  return url?.replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, `/${size}x${size}bb.$2`);
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL_MS) return untilAborted(hit.value, signal);
  // Shared, so one caller giving up does not cancel it for the others.
  const value = (async () => {
    const { response } = await fetchRemote(url);
    if (!response.ok) {
      throw new RemoteError(`The podcast directory answered ${response.status}.`, response.status);
    }
    return (await response.json()) as unknown;
  })();
  cache.set(url, { at: Date.now(), value });
  // Failures are not remembered.
  value.catch(() => cache.delete(url));
  return untilAborted(value, signal);
}

interface SearchResult {
  kind?: string;
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  feedUrl?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  trackCount?: number;
  releaseDate?: string;
}

function fromSearch(result: SearchResult): DirectoryShow | null {
  if (!result.collectionId || !result.collectionName) return null;
  const updated = result.releaseDate ? Date.parse(result.releaseDate) : NaN;
  const artwork = result.artworkUrl600 ?? artworkAt(result.artworkUrl100, 600);
  return {
    id: String(result.collectionId),
    title: result.collectionName,
    author: result.artistName ?? '',
    ...(artwork ? { artwork } : {}),
    ...(result.feedUrl ? { feedUrl: result.feedUrl } : {}),
    ...(result.primaryGenreName ? { genre: result.primaryGenreName } : {}),
    ...(result.trackCount ? { episodeCount: result.trackCount } : {}),
    ...(Number.isFinite(updated) ? { updated } : {}),
  };
}

function results(json: unknown): DirectoryShow[] {
  const list = (json as { results?: SearchResult[] } | null)?.results ?? [];
  // Shows the directory can't give a feed for can't be listened to here.
  return list.flatMap((r) => (r.kind && r.kind !== 'podcast' ? [] : (fromSearch(r) ?? [])));
}

/** Shows whose title or author match `term`. */
export async function searchShows(
  term: string,
  options: { country?: string; limit?: number; signal?: AbortSignal } = {},
): Promise<DirectoryShow[]> {
  const query = term.trim();
  if (!query) return [];
  const params = new URLSearchParams({
    media: 'podcast',
    entity: 'podcast',
    term: query,
    limit: String(options.limit ?? 50),
    country: options.country ?? defaultCountry(),
  });
  const shows = results(await getJson(`${API}/search?${params}`, options.signal));
  return shows.filter((s) => s.feedUrl);
}

/** Looks shows up by Apple id, to learn where their feeds are. */
export async function lookupShows(ids: string[], signal?: AbortSignal): Promise<DirectoryShow[]> {
  if (!ids.length) return [];
  const params = new URLSearchParams({ id: ids.join(','), entity: 'podcast' });
  return results(await getJson(`${API}/lookup?${params}`, signal));
}

/** The feed address for a show found in the directory. */
export async function feedUrlOf(show: DirectoryShow, signal?: AbortSignal): Promise<string> {
  if (show.feedUrl) return show.feedUrl;
  const [found] = await lookupShows([show.id], signal);
  if (!found?.feedUrl) throw new RemoteError(`“${show.title}” has no public feed.`);
  return found.feedUrl;
}

interface Label {
  label?: string;
  attributes?: Record<string, string>;
}

interface ChartEntry {
  'im:name'?: Label;
  'im:artist'?: Label;
  'im:image'?: Label[];
  summary?: Label;
  id?: Label;
  category?: Label;
  'im:releaseDate'?: Label;
}

function fromChart(entry: ChartEntry): DirectoryShow | null {
  const id = entry.id?.attributes?.['im:id'];
  const title = entry['im:name']?.label;
  if (!id || !title) return null;
  const images = entry['im:image'] ?? [];
  const artwork = artworkAt(images[images.length - 1]?.label, 600);
  const genre = entry.category?.attributes?.label;
  const updated = Date.parse(entry['im:releaseDate']?.label ?? '');
  return {
    id,
    title,
    author: entry['im:artist']?.label ?? '',
    ...(artwork ? { artwork } : {}),
    ...(genre ? { genre } : {}),
    ...(entry.summary?.label ? { summary: entry.summary.label } : {}),
    ...(Number.isFinite(updated) ? { updated } : {}),
  };
}

/** The most popular shows, overall or in one genre. */
export async function topShows(
  options: { genre?: number; country?: string; limit?: number; signal?: AbortSignal } = {},
): Promise<DirectoryShow[]> {
  const country = options.country ?? defaultCountry();
  const genre = options.genre ? `/genre=${options.genre}` : '';
  const url = `${API}/${country}/rss/toppodcasts/limit=${options.limit ?? 50}${genre}/json`;
  const json = (await getJson(url, options.signal)) as {
    feed?: { entry?: ChartEntry | ChartEntry[] };
  };
  const entries = json.feed?.entry;
  // A chart of one comes back as a single entry rather than a list.
  const list = Array.isArray(entries) ? entries : entries ? [entries] : [];
  return list.flatMap((e) => fromChart(e) ?? []);
}

/** Forgets cached answers (for tests). */
export function clearDirectoryCache(): void {
  cache.clear();
}
