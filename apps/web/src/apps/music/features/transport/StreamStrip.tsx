/**
 * In a small window a streamed song gets this strip at the top rather than the
 * mini bar: YouTube's player has to stay on show, so it gets its 200 px here.
 */
import { Maximize2 } from 'lucide-react';

import { currentTrack, usePlayerStore } from '@/stores/player';

import { setNowPlaying } from '../../shared/nav';
import { ArtWell, SLOT_RAIL } from '../../shared/ui/ArtWell';
import { FavouriteButton, Scrubber, Transport } from '../../shared/ui/Transport';
import { VolumePopover } from '../../shared/ui/VolumePopover';

import { PanelButtons } from './MiniPlayer';
import styles from './StreamStrip.module.css';

export function StreamStrip({ hasLyrics }: { hasLyrics: boolean }) {
  const track = usePlayerStore((s) => currentTrack(s));
  if (!track) return null;
  return (
    <section className={styles.strip}>
      <ArtWell track={track} priority={SLOT_RAIL} className={styles.well} />
      <div className={styles.side}>
        <div className={styles.names}>
          <strong>{track.title}</strong>
          <span>{track.artist}</span>
        </div>
        <Scrubber />
        <Transport size={38} />
        <div className={styles.tools}>
          <FavouriteButton path={track.path} />
          <PanelButtons hasLyrics={hasLyrics} />
          <VolumePopover popoverClassName={styles.volumePopover} />
          <button
            type="button"
            className={styles.expand}
            aria-label="Open Now Playing"
            title="Open Now Playing"
            onClick={() => setNowPlaying(true)}
          >
            <Maximize2 size={14} />
          </button>
        </div>
      </div>
    </section>
  );
}
