import {
  Check,
  CircleArrowDown,
  CircleCheck,
  ListEnd,
  ListX,
  LoaderCircle,
  MoreHorizontal,
  Pause,
  Play,
  TriangleAlert,
} from 'lucide-react';
import type { CSSProperties } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { togglePlay, usePlayerStore } from '@/stores/player';

import { cancelDownload, downloadEpisode, useDownloads } from '../library/downloads';
import { playEpisode, usePlayback } from '../library/playback';
import { dequeue, enqueue, useLibrary, type EpisodeRef } from '../library/store';
import styles from '../Pages.module.css';

import { Artwork } from './Artwork';
import { episodeMenu, type EpisodeMenuOptions } from './episode-menu';
import { episodeLabel, formatDate, formatTime, remaining } from './format';

/** The play button with how much is left, and a bar for how far in. */
export function PlayPill({ item: episodeRef }: { item: EpisodeRef }) {
  const { key, episode } = episodeRef;
  const progress = useLibrary((s) => s.progress[key]);
  const current = usePlayback((s) => s.current?.key === key);
  const status = usePlayerStore((s) => s.status);
  const time = usePlayerStore((s) => (current ? s.time : 0));
  const duration = usePlayerStore((s) => (current ? s.duration : 0));
  const playing = current && (status === 'playing' || status === 'loading');
  const length = episode.duration ?? progress?.duration;

  let label: string;
  let fraction = 0;
  if (current && duration) {
    label = `${formatTime(Math.max(0, duration - time))} left`;
    fraction = time / duration;
  } else {
    label = remaining(episode.duration, progress) || 'Play';
    if (progress?.position && length) fraction = progress.position / length;
  }

  return (
    <button
      type="button"
      className={styles.playPill}
      data-playing={playing || undefined}
      data-played={(progress?.played && !current) || undefined}
      disabled={!episode.audio}
      aria-label={playing ? `Pause ${episode.title}` : `Play ${episode.title}`}
      onClick={(event) => {
        event.stopPropagation();
        if (current) togglePlay();
        else void playEpisode(episodeRef);
      }}
    >
      {playing ? (
        <Pause size={12} fill="currentColor" />
      ) : progress?.played && !current ? (
        <Check size={12} strokeWidth={3} />
      ) : (
        <Play size={12} fill="currentColor" />
      )}
      {fraction > 0 && fraction < 1 && (
        <span
          className={styles.pillProgress}
          style={{ '--fraction': fraction } as CSSProperties}
          aria-hidden
        />
      )}
      <span>{label}</span>
    </button>
  );
}

/** Downloaded, downloading or download buttons. */
export function DownloadButton({ item: episodeRef }: { item: EpisodeRef }) {
  const { key } = episodeRef;
  const downloaded = useLibrary((s) => key in s.downloads);
  const active = useDownloads((s) => s.active[key]);
  if (!episodeRef.episode.audio) return null;
  if (downloaded) {
    return (
      <span className={styles.iconButton} data-done title="Downloaded" aria-label="Downloaded">
        <CircleCheck size={17} />
      </span>
    );
  }
  if (active && active.status !== 'failed') {
    const fraction = active.total ? active.received / active.total : 0;
    return (
      <button
        type="button"
        className={styles.iconButton}
        title={
          active.status === 'queued'
            ? 'Waiting to download — click to cancel'
            : `Downloading ${Math.round(fraction * 100)}% — click to cancel`
        }
        aria-label="Cancel download"
        onClick={(event) => {
          event.stopPropagation();
          cancelDownload(key);
        }}
      >
        {fraction > 0 ? (
          <span
            className={styles.ring}
            style={{ '--fraction': fraction } as CSSProperties}
            aria-hidden
          />
        ) : (
          <LoaderCircle size={17} className={styles.spin} />
        )}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={styles.iconButton}
      data-failed={active ? true : undefined}
      title={active ? `Download failed: ${active.error ?? ''} — click to try again` : 'Download'}
      aria-label={active ? 'Try download again' : 'Download'}
      onClick={(event) => {
        event.stopPropagation();
        downloadEpisode(episodeRef);
      }}
    >
      {active ? <TriangleAlert size={17} /> : <CircleArrowDown size={17} />}
    </button>
  );
}

function QueueButton({ item: episodeRef }: { item: EpisodeRef }) {
  const queued = useLibrary((s) => s.queue.includes(episodeRef.key));
  const current = usePlayback((s) => s.current?.key === episodeRef.key);
  if (!episodeRef.episode.audio || current) return null;
  return (
    <button
      type="button"
      className={styles.iconButton}
      data-done={queued || undefined}
      title={queued ? 'Remove from Up Next' : 'Add to Up Next'}
      aria-label={queued ? 'Remove from Up Next' : 'Add to Up Next'}
      onClick={(event) => {
        event.stopPropagation();
        if (queued) dequeue(episodeRef.key);
        else enqueue(episodeRef);
      }}
    >
      {queued ? <ListX size={17} /> : <ListEnd size={17} />}
    </button>
  );
}

/**
 * One episode in a list: its date, title and summary, and buttons to play,
 * queue, download and more. With `showShow`, the show's artwork and name
 * lead, for lists that mix shows.
 */
export function EpisodeRow({
  item: episodeRef,
  showShow,
  menu,
  onOpen,
}: {
  item: EpisodeRef;
  showShow?: boolean;
  menu: EpisodeMenuOptions;
  onOpen: (item: EpisodeRef) => void;
}) {
  const { episode, show } = episodeRef;
  const label = episodeLabel(episode);
  const openMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    openContextMenu(event, episodeMenu(episodeRef, menu));
  };
  return (
    <article
      className={styles.episode}
      tabIndex={0}
      onClick={() => onOpen(episodeRef)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) onOpen(episodeRef);
      }}
      onContextMenu={openMenu}
    >
      {showShow && <Artwork src={episode.artwork ?? show.artwork} name={show.title} size={56} />}
      <div className={styles.episodeBody}>
        <div className={styles.episodeMeta}>
          {showShow && <strong>{show.title}</strong>}
          <span>{[formatDate(episode.published), label].filter(Boolean).join(' · ')}</span>
        </div>
        <h3>{episode.title}</h3>
        {episode.summary && <p>{episode.summary}</p>}
        <div className={styles.episodeActions}>
          <PlayPill item={episodeRef} />
          <span className={styles.spacer} />
          <QueueButton item={episodeRef} />
          <DownloadButton item={episodeRef} />
          <button
            type="button"
            className={styles.iconButton}
            title="More"
            aria-label="More"
            onClick={openMenu}
          >
            <MoreHorizontal size={17} />
          </button>
        </div>
      </div>
    </article>
  );
}
