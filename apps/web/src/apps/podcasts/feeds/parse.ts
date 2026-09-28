/**
 * Reads podcast feeds: RSS 2.0 with the iTunes and Podcasting 2.0
 * namespaces, and Atom. Feeds in the wild are loose, so namespaces are
 * matched by what they are rather than their exact spelling, relative
 * addresses are resolved against the feed, and stray ampersands forgiven.
 */
import type { Enclosure, Episode, EpisodeType, Feed, Link, Transcript } from './types';

export class FeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedError';
  }
}

type Space = '' | 'itunes' | 'podcast' | 'content' | 'media' | 'atom' | 'other';

function space(el: Element): Space {
  const uri = (el.namespaceURI ?? '').toLowerCase();
  if (!uri) return '';
  if (uri.includes('itunes.com')) return 'itunes';
  if (uri.includes('podcastindex.org')) return 'podcast';
  if (uri.includes('purl.org/rss/1.0/modules/content')) return 'content';
  if (uri.includes('search.yahoo.com/mrss')) return 'media';
  if (uri.includes('w3.org/2005/atom')) return 'atom';
  return 'other';
}

function children(el: Element, name: string, ns: Space = ''): Element[] {
  return Array.from(el.children).filter((c) => c.localName === name && space(c) === ns);
}

const child = (el: Element, name: string, ns: Space = ''): Element | undefined =>
  children(el, name, ns)[0];

function text(el: Element | undefined): string {
  return el?.textContent.trim() ?? '';
}

const attr = (el: Element | undefined, name: string): string =>
  el?.getAttribute(name)?.trim() ?? '';

function absolute(url: string, base: string): string | undefined {
  if (!url) return undefined;
  try {
    const resolved = new URL(url, base);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:'
      ? resolved.href
      : undefined;
  } catch {
    return undefined;
  }
}

const number = (value: string): number | undefined => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** Seconds from `itunes:duration`: "1:02:03", "62:03", "3723" or "3723.5". */
export function parseDuration(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const parts = trimmed.split(':').map(Number);
  if (parts.length > 3 || parts.some((p) => !Number.isFinite(p) || p < 0)) return undefined;
  const seconds = parts.reduce((total, part) => total * 60 + part, 0);
  return seconds > 0 ? Math.round(seconds) : undefined;
}

/** Milliseconds since 1970 from an RFC 822 or ISO date, or 0. */
export function parseDate(value: string): number {
  if (!value) return 0;
  let time = Date.parse(value);
  // Some feeds spell out the day ("Tuesday, 02 Jan…") or add a zone name.
  if (Number.isNaN(time)) time = Date.parse(value.replace(/^[A-Za-z]+,\s*/, ''));
  if (Number.isNaN(time)) time = Date.parse(value.replace(/\s+[A-Z]{2,5}$/, ''));
  return Number.isNaN(time) ? 0 : time;
}

const explicit = (el: Element | undefined) =>
  ['yes', 'true', 'explicit'].includes(text(el).toLowerCase());

/** The first line or so of HTML show notes, as plain text. */
export function plainText(html: string, max = 300): string {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  for (const br of doc.querySelectorAll('br, p, li, div')) br.append(' ');
  const flat = doc.body.textContent.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function parseXml(source: string): Document {
  const parser = new DOMParser();
  let doc = parser.parseFromString(source, 'application/xml');
  if (doc.querySelector('parsererror')) {
    // The usual fault: a bare "&" in a title or link.
    const fixed = source.replace(/&(?!#\d+;|#x[0-9a-f]+;|[a-z][a-z0-9]*;)/gi, '&amp;');
    doc = parser.parseFromString(fixed, 'application/xml');
  }
  if (doc.querySelector('parsererror')) throw new FeedError('The feed is not valid XML.');
  return doc;
}

/* --------------------------------------------------------------- RSS */

function rssArtwork(el: Element, base: string): string | undefined {
  return (
    absolute(attr(child(el, 'image', 'itunes'), 'href'), base) ??
    absolute(text(child(el, 'image', 'itunes')), base) ??
    absolute(text(child(child(el, 'image') ?? el, 'url')), base) ??
    absolute(attr(child(el, 'thumbnail', 'media'), 'url'), base)
  );
}

function rssCategories(channel: Element): string[] {
  const names = new Set<string>();
  const walk = (el: Element) => {
    for (const category of children(el, 'category', 'itunes')) {
      const name = attr(category, 'text');
      if (name) names.add(name.replace(/&amp;/g, '&'));
      walk(category);
    }
  };
  walk(channel);
  if (!names.size) for (const c of children(channel, 'category')) if (text(c)) names.add(text(c));
  return [...names];
}

function rssEnclosure(item: Element, base: string): Enclosure | undefined {
  const candidates = [
    ...children(item, 'enclosure'),
    ...children(item, 'content', 'media'),
    ...children(child(item, 'group', 'media') ?? item, 'content', 'media'),
  ];
  for (const el of candidates) {
    const url = absolute(attr(el, 'url'), base);
    const type = attr(el, 'type').toLowerCase();
    if (!url || (type && !type.startsWith('audio/') && !type.startsWith('video/'))) continue;
    const length = number(attr(el, 'length') || attr(el, 'fileSize'));
    return { url, type: type || 'audio/mpeg', ...(length ? { length } : {}) };
  }
  return undefined;
}

function transcripts(item: Element, base: string): Transcript[] {
  return children(item, 'transcript', 'podcast').flatMap((el) => {
    const url = absolute(attr(el, 'url'), base);
    if (!url) return [];
    const language = attr(el, 'language');
    return [{ url, type: attr(el, 'type').toLowerCase(), ...(language ? { language } : {}) }];
  });
}

function episodeType(value: string): EpisodeType {
  const lower = value.toLowerCase();
  return lower === 'trailer' || lower === 'bonus' ? lower : 'full';
}

function rssEpisode(item: Element, base: string): Episode | null {
  const title = text(child(item, 'title')) || text(child(item, 'title', 'itunes'));
  const audio = rssEnclosure(item, base);
  const link = absolute(text(child(item, 'link')), base);
  const pubDate = text(child(item, 'pubDate'));
  const id = text(child(item, 'guid')) || (audio?.url ?? link ?? `${title}|${pubDate}`);
  if (!title && !audio) return null;
  const description =
    text(child(item, 'encoded', 'content')) ||
    text(child(item, 'description')) ||
    text(child(item, 'summary', 'itunes'));
  const season = number(text(child(item, 'season', 'itunes')));
  const episode = number(text(child(item, 'episode', 'itunes')));
  const duration = parseDuration(text(child(item, 'duration', 'itunes')));
  const artwork = rssArtwork(item, base);
  const chapters = absolute(attr(child(item, 'chapters', 'podcast'), 'url'), base);
  return {
    id,
    title: title || 'Untitled episode',
    description,
    summary: text(child(item, 'subtitle', 'itunes')) || plainText(description),
    published: parseDate(pubDate),
    type: episodeType(text(child(item, 'episodeType', 'itunes'))),
    explicit: explicit(child(item, 'explicit', 'itunes')),
    transcripts: transcripts(item, base),
    ...(duration ? { duration } : {}),
    ...(audio ? { audio } : {}),
    ...(artwork ? { artwork } : {}),
    ...(link ? { link } : {}),
    ...(season ? { season } : {}),
    ...(episode ? { number: episode } : {}),
    ...(chapters ? { chapters } : {}),
  };
}

function funding(channel: Element, base: string): Link[] {
  return children(channel, 'funding', 'podcast').flatMap((el) => {
    const url = absolute(attr(el, 'url'), base);
    return url ? [{ url, label: text(el) || 'Support the show' }] : [];
  });
}

function parseRss(channel: Element, url: string): Feed {
  const description =
    text(child(channel, 'encoded', 'content')) ||
    text(child(channel, 'description')) ||
    text(child(channel, 'summary', 'itunes'));
  const link = absolute(text(child(channel, 'link')), url);
  const artwork = rssArtwork(channel, url);
  const language = text(child(channel, 'language'));
  const newFeedUrl = absolute(text(child(channel, 'new-feed-url', 'itunes')), url);
  return {
    url,
    title: text(child(channel, 'title')) || 'Untitled podcast',
    author:
      text(child(channel, 'author', 'itunes')) ||
      text(child(child(channel, 'owner', 'itunes') ?? channel, 'name', 'itunes')) ||
      text(child(channel, 'managingEditor')),
    description,
    categories: rssCategories(channel),
    explicit: explicit(child(channel, 'explicit', 'itunes')),
    serial: text(child(channel, 'type', 'itunes')).toLowerCase() === 'serial',
    funding: funding(channel, url),
    episodes: children(channel, 'item').flatMap((item) => rssEpisode(item, url) ?? []),
    ...(link ? { link } : {}),
    ...(artwork ? { artwork } : {}),
    ...(language ? { language } : {}),
    ...(newFeedUrl && newFeedUrl !== url ? { newFeedUrl } : {}),
  };
}

/* -------------------------------------------------------------- Atom */

function atomLink(el: Element, rel: string, base: string): Element | undefined {
  return children(el, 'link', 'atom').find(
    (l) => (attr(l, 'rel') || 'alternate') === rel && absolute(attr(l, 'href'), base),
  );
}

function parseAtom(root: Element, url: string): Feed {
  const episodes = children(root, 'entry', 'atom').flatMap((entry): Episode[] => {
    const enclosure = atomLink(entry, 'enclosure', url);
    const audioUrl = enclosure && absolute(attr(enclosure, 'href'), url);
    const link = absolute(attr(atomLink(entry, 'alternate', url), 'href'), url);
    const title = text(child(entry, 'title', 'atom'));
    const description =
      text(child(entry, 'content', 'atom')) || text(child(entry, 'summary', 'atom'));
    const length = number(attr(enclosure, 'length'));
    const duration = parseDuration(text(child(entry, 'duration', 'itunes')));
    return [
      {
        id: text(child(entry, 'id', 'atom')) || (audioUrl ?? link ?? title),
        title: title || 'Untitled episode',
        description,
        summary: plainText(description),
        published: parseDate(
          text(child(entry, 'published', 'atom')) || text(child(entry, 'updated', 'atom')),
        ),
        type: 'full',
        explicit: false,
        transcripts: [],
        ...(audioUrl
          ? {
              audio: {
                url: audioUrl,
                type: attr(enclosure, 'type') || 'audio/mpeg',
                ...(length ? { length } : {}),
              },
            }
          : {}),
        ...(link ? { link } : {}),
        ...(duration ? { duration } : {}),
      },
    ];
  });
  const link = absolute(attr(atomLink(root, 'alternate', url), 'href'), url);
  const artwork =
    absolute(text(child(root, 'logo', 'atom')), url) ??
    absolute(attr(child(root, 'image', 'itunes'), 'href'), url) ??
    absolute(text(child(root, 'icon', 'atom')), url);
  return {
    url,
    title: text(child(root, 'title', 'atom')) || 'Untitled podcast',
    author: text(child(child(root, 'author', 'atom') ?? root, 'name', 'atom')),
    description: text(child(root, 'subtitle', 'atom')),
    categories: children(root, 'category', 'atom')
      .map((c) => attr(c, 'term'))
      .filter(Boolean),
    explicit: false,
    serial: false,
    funding: [],
    episodes,
    ...(link ? { link } : {}),
    ...(artwork ? { artwork } : {}),
  };
}

/**
 * Reads the feed in `source`, fetched from `url`. Episodes come newest
 * first whatever order the feed lists them in.
 */
export function parseFeed(source: string, url: string): Feed {
  const doc = parseXml(source.replace(/^\uFEFF/, ''));
  const root = doc.documentElement;
  let feed: Feed;
  if (root.localName === 'rss' || root.localName === 'RDF') {
    const channel = child(root, 'channel') ?? root;
    feed = parseRss(channel, url);
    // RSS 1.0 lists its items beside the channel.
    if (root.localName === 'RDF') {
      feed.episodes = Array.from(root.children)
        .filter((c) => c.localName === 'item')
        .flatMap((item) => rssEpisode(item, url) ?? []);
    }
  } else if (root.localName === 'feed' && space(root) === 'atom') {
    feed = parseAtom(root, url);
  } else {
    throw new FeedError('This address is not a podcast feed.');
  }
  // Keep the first of any repeated ids; a few hosts reuse guids.
  const seen = new Set<string>();
  feed.episodes = feed.episodes
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .sort((a, b) => b.published - a.published);
  return feed;
}
