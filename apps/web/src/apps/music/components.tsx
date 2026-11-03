import {
  ChevronDown,
  ChevronUp,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState, type CSSProperties } from 'react';

import { Slider } from '@/components/controls/Slider';
import {
  currentTrack,
  cycleRepeat,
  next,
  previous,
  seek,
  setVolume,
  togglePlay,
  toggleShuffle,
  usePlayerStore,
  type Track,
} from '@/stores/player';

import { formatDuration, placeholderColors, type SortKey } from './shared/model';
import styles from './Music.module.css';

export function Artwork({
  src,
  name,
  size,
  className,
}: {
  src?: string | undefined;
  name: string;
  size: number;
  className?: string;
}) {
  const [a, b] = placeholderColors(name);
  return (
    <div
      className={`${styles.artwork} ${className ?? ''}`}
      style={{ width: size, height: size, '--art-a': a, '--art-b': b } as CSSProperties}
    >
      {src ? <img src={src} alt="" draggable={false} /> : <Music2 size={Math.round(size * 0.4)} />}
    </div>
  );
}

/** Three bouncing bars beside the song that is playing. */
export function PlayingBars({ paused }: { paused: boolean }) {
  return (
    <span
      className={styles.bars}
      data-paused={paused || undefined}
      aria-label={paused ? 'Paused' : 'Playing'}
    >
      <span />
      <span />
      <span />
    </span>
  );
}

function Scrubber() {
  const time = usePlayerStore((s) => s.time);
  const duration = usePlayerStore((s) => s.duration);
  // While dragging, show where the thumb is rather than the audio position.
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? time;
  return (
    <div className={styles.scrubber}>
      <time>{formatDuration(shown)}</time>
      <input
        type="range"
        aria-label="Position"
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(shown, duration || 1)}
        disabled={!duration}
        style={{ '--progress': `${duration ? (shown / duration) * 100 : 0}%` } as CSSProperties}
        onChange={(event) => setDragging(Number(event.target.value))}
        onPointerUp={() => {
          if (dragging !== null) seek(dragging);
          setDragging(null);
        }}
        onKeyUp={() => {
          if (dragging !== null) seek(dragging);
          setDragging(null);
        }}
      />
      <time>-{formatDuration(Math.max(0, duration - shown))}</time>
    </div>
  );
}

export function PlayerBar() {
  const track = usePlayerStore((s) => currentTrack(s));
  const status = usePlayerStore((s) => s.status);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const volume = usePlayerStore((s) => s.volume);
  const playing = status === 'playing' || status === 'loading';
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className={styles.player}>
      <div className={styles.transport}>
        <button
          type="button"
          className={styles.modeButton}
          aria-label="Shuffle"
          aria-pressed={shuffle}
          title="Shuffle"
          onClick={toggleShuffle}
        >
          <Shuffle size={14} />
        </button>
        <button
          type="button"
          aria-label="Previous"
          title="Previous"
          disabled={!track}
          onClick={previous}
        >
          <SkipBack size={18} fill="currentColor" />
        </button>
        <button
          type="button"
          className={styles.playButton}
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play'}
          disabled={!track}
          onClick={togglePlay}
        >
          {playing ? (
            <Pause size={22} fill="currentColor" />
          ) : (
            <Play size={22} fill="currentColor" />
          )}
        </button>
        <button type="button" aria-label="Next" title="Next" disabled={!track} onClick={next}>
          <SkipForward size={18} fill="currentColor" />
        </button>
        <button
          type="button"
          className={styles.modeButton}
          aria-label={repeat === 'one' ? 'Repeat one' : 'Repeat'}
          aria-pressed={repeat !== 'off'}
          title={repeat === 'off' ? 'Repeat' : repeat === 'all' ? 'Repeat all' : 'Repeat one'}
          onClick={cycleRepeat}
        >
          {repeat === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
        </button>
      </div>

      <div className={styles.lcd} data-empty={!track || undefined}>
        {track ? (
          <>
            <Artwork src={track.artwork} name={track.album} size={40} className={styles.lcdArt} />
            <div className={styles.lcdInfo}>
              <strong>{track.title}</strong>
              <span>
                {track.artist} — {track.album}
              </span>
              <Scrubber />
            </div>
          </>
        ) : (
          <Music2 size={22} />
        )}
      </div>

      <div className={styles.volume}>
        <Slider
          variant="thin"
          label="Volume"
          icon={<VolumeIcon size={14} />}
          value={volume}
          onChange={setVolume}
        />
      </div>
    </div>
  );
}

export interface Column {
  key: SortKey;
  label: string;
}

const COLUMNS: Column[] = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Time' },
];

export function SongTable({
  tracks,
  sort,
  onSort,
  showNumbers,
  selected,
  onSelect,
  onPlay,
  onContextMenu,
  hide = [],
}: {
  tracks: Track[];
  sort?: { key: SortKey; descending: boolean };
  onSort?: (key: SortKey) => void;
  /** Album track numbers instead of the playing indicator column only. */
  showNumbers?: boolean;
  selected: string | null;
  onSelect: (path: string) => void;
  onPlay: (index: number) => void;
  onContextMenu: (event: React.MouseEvent, track: Track, index: number) => void;
  hide?: SortKey[];
}) {
  const playing = usePlayerStore((s) => currentTrack(s)?.path);
  const paused = usePlayerStore((s) => s.status !== 'playing' && s.status !== 'loading');
  const columns = COLUMNS.filter((c) => !hide.includes(c.key));

  return (
    <div className={styles.table} role="grid" aria-rowcount={tracks.length} aria-label="Songs">
      <div className={styles.headerRow} role="row">
        <span className={styles.indexCell} role="columnheader" />
        {columns.map((column) => (
          <span key={column.key} role="columnheader" className={styles[`${column.key}Cell`]}>
            {onSort ? (
              <button type="button" onClick={() => onSort(column.key)}>
                {column.label}
                {sort?.key === column.key &&
                  (sort.descending ? <ChevronDown size={12} /> : <ChevronUp size={12} />)}
              </button>
            ) : (
              column.label
            )}
          </span>
        ))}
      </div>
      {tracks.map((track, index) => (
        <div
          key={track.path}
          role="row"
          tabIndex={0}
          className={styles.row}
          aria-selected={selected === track.path}
          data-playing={playing === track.path || undefined}
          onClick={() => onSelect(track.path)}
          onDoubleClick={() => onPlay(index)}
          onKeyDown={(event) => {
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
          onFocus={() => onSelect(track.path)}
          onContextMenu={(event) => {
            onSelect(track.path);
            onContextMenu(event, track, index);
          }}
        >
          <span className={styles.indexCell} role="gridcell">
            {playing === track.path ? (
              <PlayingBars paused={paused} />
            ) : showNumbers ? (
              (track.track ?? '')
            ) : null}
          </span>
          {columns.map((column) => (
            <span key={column.key} role="gridcell" className={styles[`${column.key}Cell`]}>
              {column.key === 'duration' ? formatDuration(track.duration) : track[column.key]}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
