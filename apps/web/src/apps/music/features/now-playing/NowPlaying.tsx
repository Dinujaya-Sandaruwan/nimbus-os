/**
 * The full view of the song, washed in the colour of its cover. For a streamed
 * song the picture is YouTube's live player, and the sound-only extras step aside.
 */
import { ChevronDown, ExternalLink } from 'lucide-react';
import { type ReactNode } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { currentTrack, usePlayerStore } from '@/stores/player';

import { setNowPlaying } from '../../shared/nav';
import { streamId, youTubeUrl } from '../../shared/types';
import { ArtWell, SLOT_NOW_PLAYING } from '../../shared/ui/ArtWell';
import { FavouriteButton, Scrubber, Transport, Volume } from '../../shared/ui/Transport';
import { VolumePopover } from '../../shared/ui/VolumePopover';

import { Visualizer } from './Visualizer';
import styles from './NowPlaying.module.css';

export function NowPlaying({ panel }: { panel: ReactNode }) {
  const windowControls = useWindow();
  const track = usePlayerStore((s) => currentTrack(s));
  const video = streamId(track);

  return (
    <section
      className={styles.view}
      aria-label="Now Playing"
      data-stream={video ? true : undefined}
    >
      <header
        className={styles.head}
        onPointerDown={(event) => {
          if (!(event.target as HTMLElement).closest('button')) windowControls.startDrag(event);
        }}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button')) windowControls.toggleMaximize();
        }}
      >
        <button
          type="button"
          className={styles.close}
          aria-label="Close Now Playing"
          title="Close Now Playing (Esc)"
          onClick={() => setNowPlaying(false)}
        >
          <ChevronDown size={18} />
        </button>
        <span>Now Playing</span>
      </header>
      <div className={styles.stagePane}>
        <div className={styles.column}>
          <ArtWell track={track} priority={SLOT_NOW_PLAYING} className={styles.well} />
          <div className={styles.details}>
            {!video && track && (
              <div className={styles.visualizer}>
                <Visualizer />
              </div>
            )}
            <div className={styles.title}>
              <div className={styles.names}>
                <h2>{track?.title ?? 'Not playing'}</h2>
                <p>{track ? `${track.artist} · ${track.album}` : 'Double-click a song to start'}</p>
              </div>
              {track && <FavouriteButton path={track.path} size={18} />}
              <div className={styles.volumeButton}>
                <VolumePopover popoverClassName={styles.volumePopover} />
              </div>
              {video && (
                <a
                  className={styles.outbound}
                  href={youTubeUrl(video)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open on YouTube"
                  title="Open on YouTube"
                >
                  <ExternalLink size={15} />
                </a>
              )}
            </div>
            <Scrubber />
            <div className={styles.controls}>
              <Transport size={54} />
            </div>
            <div className={styles.volume}>
              <Volume />
            </div>
          </div>
        </div>
      </div>
      <aside className={styles.panel}>{panel}</aside>
    </section>
  );
}
