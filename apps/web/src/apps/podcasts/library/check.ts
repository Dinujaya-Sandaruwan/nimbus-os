/**
 * The regular check for new episodes while Podcasts is open: every followed
 * show is read again, new episodes are downloaded for shows that ask for it,
 * and the listener is told about them.
 */
import { notify } from '@/stores/notifications';
import { launchApp } from '@/system/launch';

import { downloadEpisode } from './downloads';
import { refreshSubscriptions, type RefreshResult } from './refresh';
import { useLibrary, type EpisodeRef } from './store';

export const APP_ID = 'podcasts';

/** Tells the listener something went wrong, as a Podcasts notification. */
export function reportProblem(title: string, error: unknown): void {
  notify({ appId: APP_ID, title, body: error instanceof Error ? error.message : String(error) });
}

let running: Promise<RefreshResult> | null = null;

/** Whether some followed show hasn't been checked for `refreshMinutes`. */
export function checkDue(now = Date.now(), state = useLibrary.getState()): boolean {
  const every = state.settings.refreshMinutes * 60_000;
  if (every <= 0) return false;
  return Object.values(state.subscriptions).some((s) => now - s.checked >= every);
}

/** Opens Podcasts on an episode, from a notification. */
function openEpisode(ref: EpisodeRef): void {
  launchApp(APP_ID, { feedUrl: ref.show.feedUrl, episode: ref.key });
}

function announce(refs: EpisodeRef[]): void {
  const [first] = refs;
  if (!first) return;
  notify({
    appId: APP_ID,
    title: first.show.title,
    body: refs.length === 1 ? first.episode.title : `${refs.length} new episodes`,
    onClick: () => openEpisode(first),
  });
}

/**
 * Checks every followed show for new episodes, then downloads and
 * announces them as each show's settings ask. A check already running is
 * shared rather than started twice.
 */
export function checkForEpisodes(signal?: AbortSignal): Promise<RefreshResult> {
  running ??= (async () => {
    const result = await refreshSubscriptions({ signal });
    const subscriptions = useLibrary.getState().subscriptions;
    const news = new Map<string, EpisodeRef[]>();
    for (const ref of result.fresh) {
      const subscription = subscriptions[ref.show.feedUrl];
      if (!subscription) continue;
      if (subscription.autoDownload && ref.episode.audio) downloadEpisode(ref);
      if (subscription.notify)
        news.set(ref.show.feedUrl, [...(news.get(ref.show.feedUrl) ?? []), ref]);
    }
    for (const refs of news.values()) announce(refs);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}
