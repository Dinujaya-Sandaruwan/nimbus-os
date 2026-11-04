/** Shelves of square covers: songs, or collections like albums and artists. */
import { ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';
import { currentTrack, usePlayerStore, type Track } from '@/stores/player';

import { Cover, type CoverTrack } from '../covers/Cover';
import { playList } from '../playback';
import { useMusicStore } from '../store';
import { streamId, youTubeUrl } from '../types';
import { useDelayed } from '../usePending';

import { songMenu } from './songMenu';
import { PlayingBars, Spinner } from './Spinner';
import styles from './TrackGrid.module.css';

export function TrackGrid({ tracks, label = 'Songs' }: { tracks: Track[]; label?: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const playing = usePlayerStore((s) => currentTrack(s)?.path ?? null);
  const status = usePlayerStore((s) => s.status);
  const showLoading = useDelayed(status === 'loading');
  const unplayable = useMusicStore((s) => s.unplayable);

  return (
    <div className={styles.grid} role="grid" aria-label={label}>
      {tracks.map((track, index) => {
        const current = playing === track.path;
        const loading = current && showLoading;
        const video = streamId(track);
        const dead = video !== null && unplayable[video] !== undefined;
        return (
          <div
            key={track.path}
            role="gridcell"
            tabIndex={0}
            className={styles.tile}
            aria-selected={selected === track.path}
            aria-busy={loading}
            data-current={current || undefined}
            data-dead={dead || undefined}
            onClick={() => setSelected(track.path)}
            onDoubleClick={() => playList(tracks, index)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.target === event.currentTarget) {
                playList(tracks, index);
              }
            }}
            onContextMenu={(event) => {
              setSelected(track.path);
              openContextMenu(event, songMenu(track, tracks, index));
            }}
          >
            <div className={styles.art}>
              <Cover track={track} className={styles.cover} />
              {loading ? (
                <span className={styles.state}>
                  <Spinner size={24} />
                </span>
              ) : current ? (
                <span className={styles.state}>
                  <PlayingBars paused={status !== 'playing'} />
                </span>
              ) : (
                <button
                  type="button"
                  className={styles.play}
                  aria-label={`Play ${track.title}`}
                  tabIndex={-1}
                  onClick={(event) => {
                    event.stopPropagation();
                    playList(tracks, index);
                  }}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  <Play size={16} fill="currentColor" strokeWidth={0} />
                </button>
              )}
            </div>
            <strong>{track.title}</strong>
            {dead ? (
              <span className={styles.refused}>
                Can’t play here
                <a
                  href={youTubeUrl(video)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  YouTube <ExternalLink size={11} />
                </a>
              </span>
            ) : (
              <span>{track.artist}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** One album or artist on a shelf; a click opens it. */
export function CollectionTile({
  track,
  name,
  detail,
  round,
  onOpen,
  onPlay,
  menu,
}: {
  /** The song whose cover stands for the collection. */
  track: CoverTrack;
  name: string;
  detail: string;
  round?: boolean;
  onOpen: () => void;
  onPlay: () => void;
  menu: () => MenuEntry[];
}) {
  return (
    <div
      role="gridcell"
      tabIndex={0}
      className={styles.tile}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target === event.currentTarget) onOpen();
      }}
      onContextMenu={(event) => openContextMenu(event, menu())}
    >
      <div className={styles.art} data-round={round || undefined}>
        <Cover track={track} label={name} className={styles.cover} />
        <button
          type="button"
          className={styles.play}
          aria-label={`Play ${name}`}
          tabIndex={-1}
          onClick={(event) => {
            event.stopPropagation();
            onPlay();
          }}
        >
          <Play size={16} fill="currentColor" strokeWidth={0} />
        </button>
      </div>
      <strong>{name}</strong>
      <span>{detail}</span>
    </div>
  );
}

export function CollectionGrid({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.grid} role="grid" aria-label={label}>
      {children}
    </div>
  );
}
