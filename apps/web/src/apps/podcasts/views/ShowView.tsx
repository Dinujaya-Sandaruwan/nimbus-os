import { Check, MoreHorizontal, Play, Plus, RefreshCw, Search, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { SegmentedControl } from '@/components/controls/SegmentedControl';
import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import { Artwork } from '../components/Artwork';
import type { EpisodeMenuOptions } from '../components/episode-menu';
import { EpisodeRow } from '../components/EpisodeRow';
import { plural } from '../components/format';
import { openLink } from '../components/links';
import { Notes } from '../components/Notes';
import { BackButton, Empty } from '../components/Page';
import { feedUrlOf, type DirectoryShow } from '../directory/itunes';
import { readNotes } from '../feeds/notes';
import type { Feed } from '../feeds/types';
import { useAsync, useFeed } from '../hooks/use-feed';
import { downloadEpisode } from '../library/downloads';
import { playEpisode } from '../library/playback';
import {
  episodeKey,
  markPlayed,
  markSeen,
  refOf,
  showInfo,
  subscribe,
  useLibrary,
  type EpisodeRef,
} from '../library/store';
import type { Navigation } from '../navigation';
import styles from '../Pages.module.css';

import { confirmUnfollow, showMenu } from './show-menu';

type Filter = 'all' | 'unplayed' | 'downloaded';
type Order = 'newest' | 'oldest';

const PAGE = 50;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unplayed', label: 'Unplayed' },
  { value: 'downloaded', label: 'Downloaded' },
];

/** The episodes to list, filtered, searched and in order. */
function useEpisodes(feed: Feed | null, filter: Filter, query: string, order: Order) {
  const progress = useLibrary((s) => s.progress);
  const downloads = useLibrary((s) => s.downloads);
  return useMemo(() => {
    if (!feed) return [];
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const list = feed.episodes
      .map((episode) => refOf(feed, episode))
      .filter(({ key, episode }) => {
        if (filter === 'unplayed' && progress[key]?.played) return false;
        if (filter === 'downloaded' && !(key in downloads)) return false;
        const text = `${episode.title} ${episode.summary}`.toLowerCase();
        return words.every((word) => text.includes(word));
      });
    return order === 'oldest' ? list.reverse() : list;
  }, [feed, filter, query, order, progress, downloads]);
}

function ShowHero({
  feed,
  preview,
  subscribed,
  onPlay,
  onMore,
}: {
  feed: Feed | null;
  preview: DirectoryShow | undefined;
  subscribed: boolean;
  onPlay: (() => void) | null;
  onMore: (event: React.MouseEvent) => void;
}) {
  const title = feed?.title ?? preview?.title ?? 'Podcast';
  const author = feed?.author ?? preview?.author;
  const artwork = feed?.artwork ?? preview?.artwork;
  return (
    <div className={styles.hero}>
      <Artwork src={artwork} name={title} size={168} />
      <div className={styles.heroText}>
        <h1>{title}</h1>
        {author && <span>{author}</span>}
        <div className={styles.headerButtons}>
          {feed &&
            (subscribed ? (
              <button
                type="button"
                className={styles.button}
                title="Unfollow"
                onClick={() => void confirmUnfollow(showInfo(feed))}
              >
                <Check size={14} /> Following
              </button>
            ) : (
              <button
                type="button"
                className={styles.button}
                data-primary
                onClick={() => subscribe(feed)}
              >
                <Plus size={14} /> Follow
              </button>
            ))}
          {onPlay && (
            <button type="button" className={styles.button} onClick={onPlay}>
              <Play size={13} fill="currentColor" /> {feed?.serial ? 'Play First' : 'Play Latest'}
            </button>
          )}
          {feed && (
            <button
              type="button"
              className={styles.iconButton}
              title="More"
              aria-label="More"
              onClick={onMore}
            >
              <MoreHorizontal size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function About({ feed }: { feed: Feed }) {
  const [expanded, setExpanded] = useState(false);
  const notes = useMemo(() => readNotes(feed.description), [feed.description]);
  const facts = [
    ...feed.categories.slice(0, 3),
    plural(feed.episodes.length, 'episode'),
    ...(feed.serial ? ['Serial'] : []),
    ...(feed.explicit ? ['Explicit'] : []),
  ];
  return (
    <div className={styles.about} data-clamped={!expanded || undefined}>
      {notes.length > 0 && <Notes notes={notes} />}
      {feed.description.length > 240 && (
        <button type="button" className={styles.linkButton} onClick={() => setExpanded((e) => !e)}>
          {expanded ? 'Less' : 'More'}
        </button>
      )}
      <div className={styles.facts}>
        {facts.map((fact) => (
          <span key={fact}>{fact}</span>
        ))}
        {feed.funding.map((link) => (
          <button
            key={link.url}
            type="button"
            className={styles.chip}
            title={link.url}
            onClick={() => openLink(link.url)}
          >
            {link.label || 'Support the Show'}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A show's page: follow it, read about it, and every episode in its feed.
 * Opened from the directory, the show's feed address may still be unknown.
 */
export function ShowView({
  nav,
  menu,
  feedUrl,
  preview,
}: {
  nav: Navigation;
  menu: EpisodeMenuOptions;
  feedUrl?: string | undefined;
  preview?: DirectoryShow | undefined;
}) {
  const lookup = useAsync(!feedUrl && preview ? `feed:${preview.id}` : null, (signal) =>
    preview ? feedUrlOf(preview, signal) : Promise.reject(new Error('No show to look up.')),
  );
  const url = feedUrl ?? lookup.value ?? null;
  const { feed, loading, error, reload } = useFeed(url);
  const subscribed = useLibrary((s) => (feed ? feed.url in s.subscriptions : false));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [chosenOrder, setOrder] = useState<Order | null>(null);
  const [shown, setShown] = useState(PAGE);
  // Serial shows are meant to be heard from the start.
  const order = chosenOrder ?? (feed?.serial ? 'oldest' : 'newest');
  const episodes = useEpisodes(feed, filter, query, order);

  // Looking at a followed show clears its count of new episodes.
  useEffect(() => {
    if (feed && subscribed) markSeen(feed);
  }, [feed, subscribed]);

  const openEpisode = (item: EpisodeRef) => nav.go({ view: 'episode', item });
  const back = nav.canGoBack ? nav.back : undefined;
  const failure = lookup.error ?? (feed ? null : error);

  if (failure && !feed) {
    return (
      <>
        <BackButton onBack={back} />
        <Empty
          icon={TriangleAlert}
          title="Couldn’t Open This Show"
          actions={
            url && (
              <button type="button" className={styles.button} onClick={reload}>
                Try Again
              </button>
            )
          }
        >
          {failure}
        </Empty>
      </>
    );
  }

  const playable = feed?.episodes.filter((e) => e.audio) ?? [];
  const first = feed?.serial ? playable.at(-1) : playable[0];
  const moreMenu = (event: React.MouseEvent) => {
    if (!feed) return;
    const extra: MenuEntry[] = [
      { label: 'Refresh', onSelect: reload },
      ...(feed.link ? [{ label: 'Open Website', onSelect: () => openLink(feed.link ?? '') }] : []),
      { type: 'separator' },
      {
        label: 'Mark All as Played',
        onSelect: () =>
          markPlayed(
            feed.episodes.map((e) => episodeKey(feed.url, e.id)),
            true,
          ),
      },
      {
        label: 'Download Latest Episode',
        disabled: !playable[0],
        onSelect: () => playable[0] && downloadEpisode(refOf(feed, playable[0])),
      },
      { type: 'separator' },
    ];
    openContextMenu(event, showMenu(showInfo(feed), extra));
  };

  return (
    <>
      <BackButton onBack={back} />
      <ShowHero
        feed={feed}
        preview={preview}
        subscribed={subscribed}
        onPlay={feed && first ? () => void playEpisode(refOf(feed, first)) : null}
        onMore={moreMenu}
      />
      {feed && <About feed={feed} />}
      {feed ? (
        <>
          <div className={styles.filterBar}>
            <SegmentedControl
              label="Episodes to show"
              value={filter}
              options={FILTERS}
              onChange={setFilter}
            />
            <button
              type="button"
              className={styles.chip}
              title="Change order"
              onClick={() => setOrder(order === 'newest' ? 'oldest' : 'newest')}
            >
              {order === 'newest' ? 'Newest First' : 'Oldest First'}
            </button>
            {loading && <RefreshCw size={14} className={styles.spin} aria-label="Updating" />}
            <label className={styles.search}>
              <Search size={13} />
              <input
                type="search"
                aria-label="Search episodes"
                placeholder="Search episodes"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>
          {episodes.length === 0 && (
            <p className={styles.message}>
              {feed.episodes.length ? 'No episodes match.' : 'This show has no episodes yet.'}
            </p>
          )}
          <div className={styles.list}>
            {episodes.slice(0, shown).map((item) => (
              <EpisodeRow key={item.key} item={item} menu={menu} onOpen={openEpisode} />
            ))}
          </div>
          {episodes.length > shown && (
            <p>
              <button
                type="button"
                className={styles.button}
                onClick={() => setShown((n) => n + PAGE)}
              >
                Show More ({episodes.length - shown} more)
              </button>
            </p>
          )}
        </>
      ) : (
        <p className={styles.message}>Loading episodes…</p>
      )}
    </>
  );
}
