/**
 * The bar along the bottom: what's playing, how to steer it, and the way into
 * the panels. Streamed songs use the strip instead, since their player must show.
 */
import { ChevronUp, Disc3, ListMusic, MicVocal, SlidersHorizontal } from 'lucide-react';

import { currentTrack, usePlayerStore } from '@/stores/player';

import { Cover } from '../../shared/covers/Cover';
import { setNowPlaying, togglePanel, useNavStore, type Panel } from '../../shared/nav';
import { FavouriteButton, Scrubber, Transport, Volume } from '../../shared/ui/Transport';
import { VolumePopover } from '../../shared/ui/VolumePopover';

import styles from './MiniPlayer.module.css';

export function PanelButtons({ hasLyrics }: { hasLyrics: boolean }) {
  const panel = useNavStore((s) => s.panel);
  const button = (id: Panel, label: string, Icon: typeof ListMusic) => (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      aria-pressed={panel === id}
      title={label}
      onClick={() => togglePanel(id)}
    >
      <Icon size={16} />
    </button>
  );
  return (
    <>
      {button('queue', 'Up Next', ListMusic)}
      {hasLyrics && button('lyrics', 'Lyrics', MicVocal)}
      {button('sound', 'Sound', SlidersHorizontal)}
    </>
  );
}

/** Its own component, so the bar isn't redrawn with every tick of the clock. */
function Hairline() {
  const progress = usePlayerStore((s) =>
    s.duration ? Math.min(100, (s.time / s.duration) * 100) : 0,
  );
  return <span className={styles.hairline} style={{ width: `${progress}%` }} />;
}

export function MiniPlayer({ hasLyrics }: { hasLyrics: boolean }) {
  const track = usePlayerStore((s) => currentTrack(s));

  return (
    <footer className={styles.bar} data-empty={!track || undefined}>
      <Hairline />
      <div className={styles.now}>
        {track ? (
          <>
            <button
              type="button"
              className={styles.art}
              aria-label="Open Now Playing"
              title="Open Now Playing"
              onClick={() => setNowPlaying(true)}
            >
              <Cover track={track} size="small" />
              <span className={styles.artHint}>
                <ChevronUp size={18} />
              </span>
            </button>
            <div className={styles.names}>
              <strong>{track.title}</strong>
              <span>{track.artist}</span>
            </div>
            <FavouriteButton path={track.path} />
          </>
        ) : (
          <>
            <span className={styles.idleArt}>
              <Disc3 size={24} strokeWidth={1.3} />
            </span>
            <div className={styles.names}>
              <strong>Not playing</strong>
              <span>Double-click a song to start</span>
            </div>
          </>
        )}
      </div>
      <div className={styles.centre}>
        <Transport size={36} />
        <div className={styles.scrub}>
          <Scrubber />
        </div>
      </div>
      <div className={styles.right}>
        <PanelButtons hasLyrics={hasLyrics} />
        <div className={styles.volume}>
          <Volume />
        </div>
        <div className={styles.volumeButton}>
          <VolumePopover popoverClassName={styles.volumePopover} />
        </div>
      </div>
    </footer>
  );
}
