import { Compass, Podcast } from 'lucide-react';
import { useMemo, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { episodeMenu, type EpisodeMenuOptions } from '../components/episode-menu';
import { EpisodeRow } from '../components/EpisodeRow';
import { formatTime } from '../components/format';
import { Empty, PageHeader, SectionHead, ShowTile } from '../components/Page';
import { useAsync } from '../hooks/use-feed';
import { cachedFeed } from '../library/feeds';
import { refOf, useLibrary, type EpisodeRef, type Subscription } from '../library/store';
import type { Navigation } from '../navigation';
import styles from '../Pages.module.css';

import { showMenu } from './show-menu';

const PER_SHOW = 8;
const PAGE = 30;

/** The latest episodes of the followed shows, from their saved feeds. */
function useNewEpisodes(subscriptions: Subscription[]) {
  // Read again whenever a show is followed, dropped or checked.
  const key = subscriptions.map((s) => `${s.feedUrl}@${s.checked}`).join('|');
  return useAsync(key || null, async () => {
    const feeds = await Promise.all(subscriptions.map((s) => cachedFeed(s.feedUrl)));
    return feeds
      .flatMap((cached) =>
        cached ? cached.feed.episodes.slice(0, PER_SHOW).map((e) => refOf(cached.feed, e)) : [],
      )
      .sort((a, b) => b.episode.published - a.episode.published);
  });
}

/** Episodes started and not finished, most recent first. */
function useInProgress(): EpisodeRef[] {
  const history = useLibrary((s) => s.history);
  const snapshots = useLibrary((s) => s.snapshots);
  const progress = useLibrary((s) => s.progress);
  return useMemo(
    () =>
      history
        .filter((key) => {
          const p = progress[key];
          return p && !p.played && p.position > 0;
        })
        .flatMap((key) => snapshots[key] ?? [])
        .slice(0, 12),
    [history, snapshots, progress],
  );
}

export function HomeView({ nav, menu }: { nav: Navigation; menu: EpisodeMenuOptions }) {
  const subscriptionMap = useLibrary((s) => s.subscriptions);
  const progress = useLibrary((s) => s.progress);
  const subscriptions = useMemo(
    () => Object.values(subscriptionMap).sort((a, b) => b.newest - a.newest),
    [subscriptionMap],
  );
  const inProgress = useInProgress();
  const latest = useNewEpisodes(subscriptions);
  const [shown, setShown] = useState(PAGE);
  const openEpisode = (item: EpisodeRef) => nav.go({ view: 'episode', item });

  if (!subscriptions.length && !inProgress.length) {
    return (
      <>
        <PageHeader title="Home" />
        <Empty
          icon={Podcast}
          title="Find Shows to Follow"
          actions={
            <>
              <button
                type="button"
                className={styles.button}
                data-primary
                onClick={() => nav.open('explore')}
              >
                <Compass size={14} /> Explore Podcasts
              </button>
              <button type="button" className={styles.button} onClick={() => nav.open('settings')}>
                Import Subscriptions
              </button>
            </>
          }
        >
          New episodes from the shows you follow appear here. Search the directory, paste a show’s
          RSS feed address, or bring your subscriptions over from another app.
        </Empty>
      </>
    );
  }

  const episodes = latest.value ?? [];
  return (
    <>
      <PageHeader title="Home" />
      {inProgress.length > 0 && (
        <>
          <SectionHead title="Continue Listening" />
          <div className={styles.shelf}>
            {inProgress.map((item) => {
              const p = progress[item.key];
              const duration = item.episode.duration ?? p?.duration;
              return (
                <ShowTile
                  key={item.key}
                  title={item.episode.title}
                  subtitle={
                    p && duration
                      ? `${formatTime(duration - p.position)} left · ${item.show.title}`
                      : item.show.title
                  }
                  artwork={item.episode.artwork ?? item.show.artwork}
                  progress={p && duration ? p.position / duration : undefined}
                  onOpen={() => openEpisode(item)}
                  onContextMenu={(event) => openContextMenu(event, episodeMenu(item, menu))}
                />
              );
            })}
          </div>
        </>
      )}
      {subscriptions.length > 0 && (
        <>
          <SectionHead
            title="Your Shows"
            action="See All"
            onAction={() => nav.open('subscriptions')}
          />
          <div className={styles.shelf}>
            {subscriptions.map((show) => (
              <ShowTile
                key={show.feedUrl}
                title={show.title}
                subtitle={show.author}
                artwork={show.artwork}
                badge={show.unseen}
                onOpen={() => nav.go({ view: 'show', feedUrl: show.feedUrl })}
                onContextMenu={(event) => openContextMenu(event, showMenu(show))}
              />
            ))}
          </div>
          <SectionHead title="New Episodes" />
          {latest.loading && !episodes.length && <p className={styles.message}>Loading…</p>}
          <div className={styles.list}>
            {episodes.slice(0, shown).map((item) => (
              <EpisodeRow key={item.key} item={item} showShow menu={menu} onOpen={openEpisode} />
            ))}
          </div>
          {episodes.length > shown && (
            <p>
              <button
                type="button"
                className={styles.button}
                onClick={() => setShown((n) => n + PAGE)}
              >
                Show More
              </button>
            </p>
          )}
        </>
      )}
    </>
  );
}
