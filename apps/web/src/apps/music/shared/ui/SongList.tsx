/** The song table: double-click plays, covers are square, and the row shows when it's waiting. */
import { ChevronDown, ChevronUp, ExternalLink, MoreHorizontal, Play } from 'lucide-react';
import { memo, useCallback, useRef, useState, type ReactNode } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';
import { currentTrack, usePlayerStore, type Track } from '@/stores/player';

import { Cover } from '../covers/Cover';
import { formatDuration, type SortKey } from '../model';
import { playList } from '../playback';
import { setSort, useMusicStore } from '../store';
import { streamId, youTubeUrl } from '../types';
import { useDelayed } from '../usePending';

import { songMenu } from './songMenu';
import { PlayingBars, Spinner } from './Spinner';
import { FavouriteButton } from './Transport';
import styles from './SongList.module.css';

export interface SongListProps {
  tracks: Track[];
  /** Album track numbers instead of covers. */
  numbered?: boolean;
  /** Offers the columns as sort controls. */
  sortable?: boolean;
  /** The list's songs can be dragged into a new order. */
  onReorder?: (from: number, to: number) => void;
  /** More menu entries for a song, e.g. taking it off this playlist. */
  extraMenu?: (track: Track, index: number) => MenuEntry[];
  label?: string;
}

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Time' },
];

function SortHeader() {
  const sort = useMusicStore((s) => s.sort);
  return (
    <div className={styles.header} role="row">
      {COLUMNS.map(({ key, label }) => (
        <span key={key} className={styles[`head_${key}`]} role="columnheader">
          <button type="button" onClick={() => setSort(key)}>
            {label}
            {sort.key === key &&
              (sort.descending ? <ChevronDown size={12} /> : <ChevronUp size={12} />)}
          </button>
        </span>
      ))}
    </div>
  );
}

interface RowProps {
  track: Track;
  index: number;
  numbered: boolean | undefined;
  selected: boolean;
  current: boolean;
  paused: boolean;
  loading: boolean;
  dead: boolean;
  dropTarget: boolean;
  draggable: boolean;
  onSelect: (path: string) => void;
  onPlay: (index: number) => void;
  onMenu: (event: React.MouseEvent, track: Track, index: number) => void;
  onDragStart: (index: number) => void;
  onDragOver: (index: number) => void;
  onDrop: (index: number) => void;
}

const Row = memo(function Row({
  track,
  index,
  numbered,
  selected,
  current,
  paused,
  loading,
  dead,
  dropTarget,
  draggable,
  onSelect,
  onPlay,
  onMenu,
  onDragStart,
  onDragOver,
  onDrop,
}: RowProps) {
  const video = streamId(track);
  let state: ReactNode = null;
  if (loading) state = <Spinner size={16} />;
  else if (current) state = <PlayingBars paused={paused} />;
  return (
    <div
      role="row"
      tabIndex={0}
      className={styles.row}
      aria-selected={selected}
      aria-busy={loading}
      data-current={current || undefined}
      data-dead={dead || undefined}
      data-drop={dropTarget || undefined}
      draggable={draggable}
      onClick={() => onSelect(track.path)}
      onDoubleClick={() => onPlay(index)}
      onContextMenu={(event) => {
        onSelect(track.path);
        onMenu(event, track, index);
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter') onPlay(index);
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          const sibling = (
            event.key === 'ArrowDown'
              ? event.currentTarget.nextElementSibling
              : event.currentTarget.previousElementSibling
          ) as HTMLElement | null;
          if (sibling?.getAttribute('role') === 'row' && sibling.tabIndex === 0) {
            sibling.focus();
            sibling.click();
          }
        }
      }}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        onDragStart(index);
      }}
      onDragOver={(event) => {
        if (!draggable) return;
        event.preventDefault();
        onDragOver(index);
      }}
      onDrop={(event) => {
        if (!draggable) return;
        event.preventDefault();
        onDrop(index);
      }}
    >
      <div className={styles.art} role="gridcell">
        {numbered ? (
          <span className={styles.number}>{track.track ?? ''}</span>
        ) : (
          <Cover track={track} size="small" className={styles.cover} />
        )}
        <span className={styles.state} data-on={state ? true : undefined}>
          {state}
        </span>
        {!state && (
          <button
            type="button"
            className={styles.rowPlay}
            aria-label={`Play ${track.title}`}
            tabIndex={-1}
            onClick={(event) => {
              event.stopPropagation();
              onPlay(index);
            }}
            onDoubleClick={(event) => event.stopPropagation()}
          >
            <Play size={15} fill="currentColor" strokeWidth={0} />
          </button>
        )}
      </div>
      <div className={styles.names} role="gridcell">
        <strong>{track.title}</strong>
        {dead ? (
          <span className={styles.refused}>
            Can’t play here
            {video && (
              <a
                href={youTubeUrl(video)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
              >
                Open on YouTube <ExternalLink size={11} />
              </a>
            )}
          </span>
        ) : (
          <span>{track.artist}</span>
        )}
      </div>
      <span className={styles.album} role="gridcell">
        {track.album}
      </span>
      <span className={styles.heart} role="gridcell">
        <FavouriteButton path={track.path} />
      </span>
      <span className={styles.time} role="gridcell">
        {formatDuration(track.duration)}
      </span>
      <button
        type="button"
        className={styles.more}
        aria-label={`More for ${track.title}`}
        title="More"
        onClick={(event) => {
          event.stopPropagation();
          onMenu(event, track, index);
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <MoreHorizontal size={16} />
      </button>
    </div>
  );
});

export function SongList({
  tracks,
  numbered,
  sortable,
  onReorder,
  extraMenu,
  label = 'Songs',
}: SongListProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const dragFrom = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const playing = usePlayerStore((s) => currentTrack(s)?.path ?? null);
  const status = usePlayerStore((s) => s.status);
  const showLoading = useDelayed(status === 'loading');
  const unplayable = useMusicStore((s) => s.unplayable);

  // Stable handlers keep a change of song from redrawing every row of a long library.
  const onPlay = useCallback((index: number) => playList(tracks, index), [tracks]);
  const onMenu = useCallback(
    (event: React.MouseEvent, track: Track, index: number) => {
      openContextMenu(event, songMenu(track, tracks, index, extraMenu?.(track, index) ?? []));
    },
    [tracks, extraMenu],
  );
  const onDragStart = useCallback((index: number) => {
    dragFrom.current = index;
    setDragging(index);
  }, []);
  const onDrop = useCallback(
    (to: number) => {
      const from = dragFrom.current;
      if (from !== null && from !== to) onReorder?.(from, to);
      dragFrom.current = null;
      setDragging(null);
      setOver(null);
    },
    [onReorder],
  );

  return (
    <div className={styles.list} role="grid" aria-rowcount={tracks.length} aria-label={label}>
      {sortable && <SortHeader />}
      {tracks.map((track, index) => {
        const video = streamId(track);
        return (
          <Row
            key={`${track.path}:${index}`}
            track={track}
            index={index}
            numbered={numbered}
            selected={selected === track.path}
            current={playing === track.path}
            paused={status !== 'playing'}
            loading={showLoading && playing === track.path}
            dead={video !== null && unplayable[video] !== undefined}
            dropTarget={over === index && dragging !== null && dragging !== index}
            draggable={onReorder !== undefined}
            onSelect={setSelected}
            onPlay={onPlay}
            onMenu={onMenu}
            onDragStart={onDragStart}
            onDragOver={setOver}
            onDrop={onDrop}
          />
        );
      })}
    </div>
  );
}
