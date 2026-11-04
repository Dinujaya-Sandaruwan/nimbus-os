/** What plays now and next: drag to reorder, Play Next to pull a song up, or take it off. */
import { GripVertical, ListStart, X } from 'lucide-react';
import { useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';
import { jumpTo, moveUpcoming, removeFromOrder, usePlayerStore, type Track } from '@/stores/player';

import { Cover } from '../../shared/covers/Cover';
import { clearUpNextWithUndo } from '../../shared/undoable';
import { songMenu } from '../../shared/ui/songMenu';
import { PlayingBars, Spinner } from '../../shared/ui/Spinner';
import { useDelayed } from '../../shared/usePending';

import styles from './QueuePanel.module.css';

/**
 * The menu a song has everywhere, with its first entries about its place in this queue: Play and
 * Play Next would otherwise start a new queue, or add a second copy to this one.
 */
function queueRowMenu(track: Track, at: number, position: number): MenuEntry[] {
  const [, , , ...others] = songMenu(track, [track], 0);
  return [
    { label: 'Play', onSelect: () => jumpTo(at) },
    {
      label: 'Play Next',
      disabled: at === position + 1,
      onSelect: () => moveUpcoming(at, position + 1),
    },
    { label: 'Remove from Queue', onSelect: () => removeFromOrder(at) },
    ...others,
  ];
}

function Names({ track }: { track: Track }) {
  return (
    <span className={styles.names}>
      <strong>{track.title}</strong>
      <span>{track.artist}</span>
    </span>
  );
}

export function QueuePanel() {
  const queue = usePlayerStore((s) => s.queue);
  const order = usePlayerStore((s) => s.order);
  const position = usePlayerStore((s) => s.position);
  const status = usePlayerStore((s) => s.status);
  const repeat = usePlayerStore((s) => s.repeat);
  const showLoading = useDelayed(status === 'loading');
  const [from, setFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const nowIndex = order[position];
  const now = nowIndex === undefined ? undefined : queue[nowIndex];
  const upcoming = order.map((index, at) => ({ at, index })).filter(({ at }) => at > position);

  if (!now) {
    return <p className={styles.empty}>Double-click a song to start. What’s next shows up here.</p>;
  }

  return (
    <div className={styles.panel}>
      <div className={styles.heading}>Now playing</div>
      <div className={styles.row} data-current>
        <span className={styles.art}>
          <Cover track={now} size="small" />
          <span className={styles.state}>
            {showLoading ? <Spinner size={14} /> : <PlayingBars paused={status !== 'playing'} />}
          </span>
        </span>
        <Names track={now} />
      </div>

      <div className={styles.heading}>
        <span>
          Up next{upcoming.length ? ` · ${upcoming.length}` : ''}
          {repeat === 'all' ? ' · repeats' : ''}
        </span>
        {upcoming.length > 0 && (
          <button type="button" onClick={clearUpNextWithUndo}>
            Clear
          </button>
        )}
      </div>
      {upcoming.length === 0 && (
        <p className={styles.empty}>
          {repeat === 'all'
            ? 'The queue starts again after this song.'
            : 'Nothing after this song.'}
        </p>
      )}
      <ol
        className={styles.list}
        onDragEnd={() => {
          setFrom(null);
          setOver(null);
        }}
      >
        {upcoming.map(({ at, index }) => {
          const track = queue[index];
          if (!track) return null;
          return (
            <li
              key={`${index}-${at}`}
              className={styles.row}
              tabIndex={0}
              draggable
              data-drop={(over === at && from !== null && from !== at) || undefined}
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move';
                setFrom(at);
              }}
              onDragOver={(event) => {
                if (from === null) return;
                event.preventDefault();
                setOver(at);
              }}
              onDrop={(event) => {
                event.preventDefault();
                if (from !== null && from !== at) moveUpcoming(from, at);
                setFrom(null);
                setOver(null);
              }}
              onDoubleClick={() => jumpTo(at)}
              onContextMenu={(event) => openContextMenu(event, queueRowMenu(track, at, position))}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter') jumpTo(at);
                else if (event.key === 'Delete' || event.key === 'Backspace') removeFromOrder(at);
              }}
            >
              <span className={styles.grip} aria-hidden>
                <GripVertical size={13} />
              </span>
              <span className={styles.art}>
                <Cover track={track} size="small" />
              </span>
              <Names track={track} />
              <span className={styles.tools}>
                {at > position + 1 && (
                  <button
                    type="button"
                    aria-label={`Play ${track.title} next`}
                    title="Play Next"
                    onClick={() => moveUpcoming(at, position + 1)}
                  >
                    <ListStart size={14} />
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${track.title} from the queue`}
                  title="Remove"
                  onClick={() => removeFromOrder(at)}
                >
                  <X size={14} />
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
