/**
 * OPML, the file every podcast app uses to move a list of followed shows
 * from one app to another.
 */
import { loadFeed } from './feeds';
import { isSubscribed, subscribe, type ShowInfo } from './store';

export interface OpmlShow {
  url: string;
  title?: string;
}

/** The feeds listed in an OPML file, once each, in order. */
export function parseOpml(source: string): OpmlShow[] {
  const doc = new DOMParser().parseFromString(source.replace(/^\uFEFF/, ''), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('This file isn’t an OPML subscription list.');
  }
  const shows: OpmlShow[] = [];
  const seen = new Set<string>();
  for (const outline of Array.from(doc.getElementsByTagName('outline'))) {
    const url = (outline.getAttribute('xmlUrl') ?? outline.getAttribute('xmlurl') ?? '').trim();
    if (!/^https?:\/\//i.test(url) || seen.has(url)) continue;
    seen.add(url);
    const title = outline.getAttribute('title') ?? outline.getAttribute('text');
    shows.push(title ? { url, title } : { url });
  }
  return shows;
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** An OPML file listing `shows`. */
export function toOpml(shows: ShowInfo[], now = new Date()): string {
  const outlines = shows
    .map(
      (show) =>
        `    <outline type="rss" text="${escape(show.title)}" title="${escape(show.title)}" xmlUrl="${escape(show.feedUrl)}"/>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head>
    <title>Nimbus Podcasts subscriptions</title>
    <dateCreated>${now.toUTCString()}</dateCreated>
  </head>
  <body>
${outlines}
  </body>
</opml>
`;
}

export interface ImportResult {
  added: number;
  /** Shows already followed. */
  skipped: number;
  failed: { url: string; title?: string; error: unknown }[];
}

/** Follows every show in an OPML file, reading a few feeds at a time. */
export async function importOpml(
  source: string,
  onProgress?: (done: number, total: number) => void,
): Promise<ImportResult> {
  const shows = parseOpml(source);
  const result: ImportResult = { added: 0, skipped: 0, failed: [] };
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < shows.length) {
      const show = shows[next++];
      if (!show) continue;
      if (isSubscribed(show.url)) {
        result.skipped++;
      } else {
        try {
          subscribe(await loadFeed(show.url));
          result.added++;
        } catch (error) {
          result.failed.push({ ...show, error });
        }
      }
      onProgress?.(++done, shows.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, shows.length) }, worker));
  return result;
}
