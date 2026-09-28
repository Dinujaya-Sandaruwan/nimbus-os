import { Bookmark, CircleArrowDown, History, ListMusic, Podcast } from 'lucide-react';
import { useMemo, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { confirm } from '@/stores/dialogs';

import type { EpisodeMenuOptions } from '../components/episode-menu';
import { EpisodeRow } from '../components/EpisodeRow';
import { formatSize, plural } from '../components/format';
import { openPodcastsFolder } from '../components/links';
import { Empty, PageHeader, SectionHead, ShowTile } from '../components/Page';
import { APP_ID } from '../library/check';
import { deleteDownload, useDownloads } from '../library/downloads';
import { usePlayback } from '../library/playback';
import {
  clearHistory,
  clearQueue,
  dequeue,
  moveInQueue,
  removeFromHistory,
  useLibrary,
  type EpisodeRef,
} from '../library/store';
import type { Navigation } from '../navigation';
import styles from '../Pages.module.css';

import { showMenu } from './show-menu';

interface ListProps {
  nav: Navigation;
  menu: EpisodeMenuOptions;
}

/** The snapshots of the episodes in one of the library's lists. */
function useRefs(keys: string[]): EpisodeRef[] {
  const snapshots = useLibrary((s) => s.snapshots);
  return useMemo(() => keys.flatMap((key) => snapshots[key] ?? []), [keys, snapshots]);
}

export function SubscriptionsView({ nav }: { nav: Navigation }) {
  const subscriptions = useLibrary((s) => s.subscriptions);
  const shows = useMemo(
    () =>
      Object.values(subscriptions).sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
      ),
    [subscriptions],
  );
  return (
    <>
      <PageHeader title="Subscriptions" subtitle={plural(shows.length, 'show')} />
      {shows.length ? (
        <div className={styles.grid}>
          {shows.map((show) => (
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
      ) : (
        <Empty
          icon={Podcast}
          title="No Subscriptions"
          actions={
            <button
              type="button"
              className={styles.button}
              data-primary
              onClick={() => nav.open('explore')}
            >
              Explore Podcasts
            </button>
          }
        >
          Shows you follow appear here, with a count of their new episodes.
        </Empty>
      )}
    </>
  );
}

/** Where a dragged episode would land in Up Next, as an index without it. */
function dropIndex(from: number, over: number, after: boolean): number {
  const at = after ? over + 1 : over;
  return from < at ? at - 1 : at;
}

export function QueueView({ nav, menu }: ListProps) {
  const queue = useLibrary((s) => s.queue);
  const current = usePlayback((s) => s.current);
  const refs = useRefs(queue);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<{ key: string; after: boolean } | null>(null);
  const openEpisode = (item: EpisodeRef) => nav.go({ view: 'episode', item });

  const drop = () => {
    if (dragging && over) {
      const from = queue.indexOf(dragging);
      const target = queue.indexOf(over.key);
      if (from >= 0 && target >= 0) moveInQueue(dragging, dropIndex(from, target, over.after));
    }
    setDragging(null);
    setOver(null);
  };

  return (
    <>
      <PageHeader title="Up Next" subtitle={refs.length ? plural(refs.length, 'episode') : ''}>
        {refs.length > 0 && (
          <button type="button" className={styles.button} onClick={clearQueue}>
            Clear
          </button>
        )}
      </PageHeader>
      {current && (
        <>
          <SectionHead title="Now Playing" />
          <EpisodeRow item={current} showShow menu={menu} onOpen={openEpisode} />
          {refs.length > 0 && <SectionHead title="Next" />}
        </>
      )}
      {refs.length === 0 && !current && (
        <Empty icon={ListMusic} title="Nothing Up Next">
          Add episodes to play them one after another. Drag them here to change the order.
        </Empty>
      )}
      <div className={styles.list}>
        {refs.map((item, index) => (
          <div
            key={item.key}
            className={styles.dragItem}
            draggable
            data-dragging={dragging === item.key || undefined}
            data-over={
              over?.key === item.key && dragging !== item.key
                ? over.after
                  ? 'after'
                  : 'before'
                : undefined
            }
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', item.episode.title);
              setDragging(item.key);
            }}
            onDragOver={(event) => {
              if (!dragging) return;
              event.preventDefault();
              const box = event.currentTarget.getBoundingClientRect();
              const after = event.clientY > box.top + box.height / 2;
              if (over?.key !== item.key || over.after !== after) setOver({ key: item.key, after });
            }}
            onDrop={(event) => {
              event.preventDefault();
              drop();
            }}
            onDragEnd={() => {
              setDragging(null);
              setOver(null);
            }}
          >
            <EpisodeRow
              item={item}
              showShow
              onOpen={openEpisode}
              menu={{
                ...menu,
                extra: [
                  {
                    label: 'Move to Top',
                    disabled: index === 0,
                    onSelect: () => moveInQueue(item.key, 0),
                  },
                  {
                    label: 'Move to Bottom',
                    disabled: index === refs.length - 1,
                    onSelect: () => moveInQueue(item.key, queue.length),
                  },
                  { label: 'Remove from Up Next', onSelect: () => dequeue(item.key) },
                ],
              }}
            />
          </div>
        ))}
      </div>
    </>
  );
}

export function DownloadsView({ nav, menu }: ListProps) {
  const downloads = useLibrary((s) => s.downloads);
  const keys = useMemo(
    () =>
      Object.keys(downloads).sort(
        (a, b) => (downloads[b]?.added ?? 0) - (downloads[a]?.added ?? 0),
      ),
    [downloads],
  );
  const active = useDownloads((s) => s.active);
  const pending = useMemo(() => Object.values(active).map((a) => a.ref), [active]);
  const refs = useRefs(keys);
  const total = Object.values(downloads).reduce((sum, d) => sum + d.size, 0);
  const removeAll = async () => {
    const ok = await confirm({
      title: `Remove ${plural(keys.length, 'download')}?`,
      message: 'The episodes stay in their shows, to stream or download again.',
      confirmLabel: 'Remove',
      destructive: true,
      appId: APP_ID,
    });
    if (ok) await Promise.all(keys.map((key) => deleteDownload(key)));
  };
  return (
    <>
      <PageHeader
        title="Downloads"
        subtitle={keys.length ? `${plural(keys.length, 'episode')} · ${formatSize(total)}` : ''}
      >
        <button type="button" className={styles.button} onClick={openPodcastsFolder}>
          Show in Files
        </button>
        {keys.length > 0 && (
          <button type="button" className={styles.button} onClick={() => void removeAll()}>
            Remove All
          </button>
        )}
      </PageHeader>
      {pending.length > 0 && (
        <>
          <SectionHead title="Downloading" />
          <div className={styles.list}>
            {pending.map((item) => (
              <EpisodeRow
                key={item.key}
                item={item}
                showShow
                menu={menu}
                onOpen={(i) => nav.go({ view: 'episode', item: i })}
              />
            ))}
          </div>
          {refs.length > 0 && <SectionHead title="Downloaded" />}
        </>
      )}
      {refs.length ? (
        <div className={styles.list}>
          {refs.map((item) => (
            <EpisodeRow
              key={item.key}
              item={item}
              showShow
              menu={menu}
              onOpen={(i) => nav.go({ view: 'episode', item: i })}
            />
          ))}
        </div>
      ) : pending.length ? null : (
        <Empty icon={CircleArrowDown} title="No Downloads">
          Downloaded episodes play without a connection. They’re saved in your Podcasts folder.
        </Empty>
      )}
    </>
  );
}

export function SavedView({ nav, menu }: ListProps) {
  const refs = useRefs(useLibrary((s) => s.saved));
  return (
    <>
      <PageHeader title="Saved" subtitle={refs.length ? plural(refs.length, 'episode') : ''} />
      {refs.length ? (
        <div className={styles.list}>
          {refs.map((item) => (
            <EpisodeRow
              key={item.key}
              item={item}
              showShow
              menu={menu}
              onOpen={(i) => nav.go({ view: 'episode', item: i })}
            />
          ))}
        </div>
      ) : (
        <Empty icon={Bookmark} title="Nothing Saved">
          Save episodes you want to come back to.
        </Empty>
      )}
    </>
  );
}

export function HistoryView({ nav, menu }: ListProps) {
  const refs = useRefs(useLibrary((s) => s.history));
  const clear = async () => {
    const ok = await confirm({
      title: 'Clear your listening history?',
      message: 'Where you left off in each episode is kept.',
      confirmLabel: 'Clear',
      destructive: true,
      appId: APP_ID,
    });
    if (ok) clearHistory();
  };
  return (
    <>
      <PageHeader title="History" subtitle={refs.length ? plural(refs.length, 'episode') : ''}>
        {refs.length > 0 && (
          <button type="button" className={styles.button} onClick={() => void clear()}>
            Clear
          </button>
        )}
      </PageHeader>
      {refs.length ? (
        <div className={styles.list}>
          {refs.map((item) => (
            <EpisodeRow
              key={item.key}
              item={item}
              showShow
              onOpen={(i) => nav.go({ view: 'episode', item: i })}
              menu={{
                ...menu,
                extra: [
                  { label: 'Remove from History', onSelect: () => removeFromHistory(item.key) },
                ],
              }}
            />
          ))}
        </div>
      ) : (
        <Empty icon={History} title="No History">
          Episodes you play are listed here.
        </Empty>
      )}
    </>
  );
}
