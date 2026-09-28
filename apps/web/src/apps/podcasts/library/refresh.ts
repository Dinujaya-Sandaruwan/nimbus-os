/**
 * Checking followed shows for new episodes: every feed is read again,
 * moved feeds are followed, and episodes newer than the last check are
 * handed back so the app can tell the listener and download them.
 */
import type { Feed } from '../feeds/types';

import { loadFeed } from './feeds';
import {
  isSubscribed,
  moveFeed,
  refOf,
  refreshSnapshots,
  updateSubscription,
  useLibrary,
  type EpisodeRef,
} from './store';

export interface RefreshResult {
  checked: number;
  /** Shows whose feeds could not be read, with why. */
  failed: { feedUrl: string; title: string; error: unknown }[];
  /** Episodes that came out since the last check, newest first. */
  fresh: EpisodeRef[];
}

const CONCURRENCY = 4;

/** Reads a followed show's feed again, moving the subscription if the feed moved. */
async function refreshShow(feedUrl: string, signal?: AbortSignal): Promise<Feed> {
  let feed = await loadFeed(feedUrl, { force: true, signal });
  if (feed.newFeedUrl && !isSubscribed(feed.newFeedUrl)) {
    const moved = await loadFeed(feed.newFeedUrl, { force: true, signal }).catch(() => null);
    // Only move when the new address really holds the show.
    if (moved?.episodes.length) {
      moveFeed(feedUrl, feed.newFeedUrl);
      feed = moved;
    }
  }
  return feed;
}

/** Checks `feedUrls` (every followed show by default) for new episodes. */
export async function refreshSubscriptions(
  options: { feedUrls?: string[]; signal?: AbortSignal } = {},
): Promise<RefreshResult> {
  const subscriptions = useLibrary.getState().subscriptions;
  const urls = options.feedUrls ?? Object.keys(subscriptions);
  const result: RefreshResult = { checked: 0, failed: [], fresh: [] };
  let next = 0;

  const worker = async () => {
    while (next < urls.length && !options.signal?.aborted) {
      const url = urls[next++];
      const subscription = url ? useLibrary.getState().subscriptions[url] : undefined;
      if (!url || !subscription) continue;
      try {
        const feed = await refreshShow(url, options.signal);
        const current = useLibrary.getState().subscriptions[feed.url] ?? subscription;
        const fresh = feed.episodes.filter((e) => e.published > current.newest);
        const unseen = feed.episodes.filter((e) => e.published > current.seen).length;
        updateSubscription(feed.url, {
          title: feed.title,
          author: feed.author,
          ...(feed.artwork ? { artwork: feed.artwork } : {}),
          checked: Date.now(),
          newest: Math.max(current.newest, feed.episodes[0]?.published ?? 0),
          unseen,
        });
        refreshSnapshots(feed);
        // A newly followed show's back catalogue is not news.
        if (current.newest > 0) result.fresh.push(...fresh.map((e) => refOf(feed, e)));
        result.checked++;
      } catch (error) {
        result.failed.push({ feedUrl: url, title: subscription.title, error });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, urls.length) }, worker));
  result.fresh.sort((a, b) => b.episode.published - a.episode.published);
  return result;
}
