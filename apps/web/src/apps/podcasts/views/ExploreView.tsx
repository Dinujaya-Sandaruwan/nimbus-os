import { Rss, Search, SearchX } from 'lucide-react';
import { useEffect, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { Empty, PageHeader, SectionHead, ShowTile } from '../components/Page';
import {
  defaultCountry,
  GENRES,
  searchShows,
  topShows,
  type DirectoryShow,
} from '../directory/itunes';
import { feedAddress } from '../directory/feed-address';
import { useAsync } from '../hooks/use-feed';
import { useLibrary } from '../library/store';
import type { Navigation } from '../navigation';
import styles from '../Pages.module.css';

function DirectoryGrid({ shows, nav }: { shows: DirectoryShow[]; nav: Navigation }) {
  const open = (show: DirectoryShow) =>
    nav.go({ view: 'show', ...(show.feedUrl ? { feedUrl: show.feedUrl } : {}), preview: show });
  return (
    <div className={styles.grid}>
      {shows.map((show) => (
        <ShowTile
          key={show.id}
          title={show.title}
          subtitle={show.author}
          artwork={show.artwork}
          onOpen={() => open(show)}
          onContextMenu={(event) =>
            openContextMenu(event, [{ label: 'Open', onSelect: () => open(show) }])
          }
        />
      ))}
    </div>
  );
}

/**
 * Explore: the directory's top shows by genre, a search of every show
 * the directory knows, and any feed pasted in by address.
 */
export function ExploreView({
  nav,
  query = '',
  genre,
}: {
  nav: Navigation;
  query?: string | undefined;
  genre?: number | undefined;
}) {
  const country = useLibrary((s) => s.settings.country) ?? defaultCountry();
  const [text, setText] = useState(query);
  const address = feedAddress(text);

  // Searching as the listener types, once they pause.
  useEffect(() => {
    if (text.trim() === query) return;
    const timer = setTimeout(() => nav.replace({ view: 'explore', query: text.trim() }), 400);
    return () => clearTimeout(timer);
  }, [text, query, nav]);

  const searching = query !== '' && !feedAddress(query);
  const results = useAsync(searching ? `search:${country}:${query}` : null, (signal) =>
    searchShows(query, { country, limit: 60, signal }),
  );
  const charts = useAsync(query ? null : `top:${country}:${genre ?? 'all'}`, (signal) =>
    topShows({ ...(genre ? { genre } : {}), country, limit: 60, signal }),
  );
  const genreName = GENRES.find((g) => g.id === genre)?.name;

  let body: React.ReactNode;
  if (address) {
    body = (
      <Empty
        icon={Rss}
        title="Open This Feed?"
        actions={
          <button
            type="button"
            className={styles.button}
            data-primary
            onClick={() => nav.go({ view: 'show', feedUrl: address })}
          >
            Open Feed
          </button>
        }
      >
        {address}
      </Empty>
    );
  } else if (searching) {
    const shows = results.value ?? [];
    body = results.error ? (
      <p className={styles.message}>Couldn’t search the directory: {results.error}</p>
    ) : results.loading ? (
      <p className={styles.message}>Searching…</p>
    ) : shows.length ? (
      <DirectoryGrid shows={shows} nav={nav} />
    ) : (
      <Empty icon={SearchX} title="No Shows Found">
        Try other words, or paste the show’s RSS feed address.
      </Empty>
    );
  } else {
    body = (
      <>
        <div className={styles.chips} role="radiogroup" aria-label="Genre">
          {[{ id: 0, name: 'All' }, ...GENRES].map((g) => (
            <button
              key={g.id}
              type="button"
              role="radio"
              className={styles.chip}
              aria-checked={(genre ?? 0) === g.id}
              aria-pressed={(genre ?? 0) === g.id}
              onClick={() => nav.replace({ view: 'explore', ...(g.id ? { genre: g.id } : {}) })}
            >
              {g.name}
            </button>
          ))}
        </div>
        <SectionHead title={genreName ? `Top ${genreName} Shows` : 'Top Shows'} />
        {charts.error ? (
          <p className={styles.message}>Couldn’t reach the podcast directory: {charts.error}</p>
        ) : charts.loading ? (
          <p className={styles.message}>Loading…</p>
        ) : (
          <DirectoryGrid shows={charts.value ?? []} nav={nav} />
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Explore" />
      <label className={`${styles.search} ${styles.bigSearch}`}>
        <Search size={15} />
        <input
          type="search"
          aria-label="Search podcasts or paste a feed address"
          placeholder="Search podcasts or paste an RSS feed address"
          value={text}
          autoFocus
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && address) nav.go({ view: 'show', feedUrl: address });
            if (event.key === 'Escape') setText('');
          }}
        />
      </label>
      {body}
    </>
  );
}
