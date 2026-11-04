/** The Driving Music playlist: a hero to shuffle from, then its songs in their own order. */
import { ExternalLink, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';

import { currentTrack, usePlayerStore } from '@/stores/player';

import { smallThumbnail } from '../../shared/covers/generated';
import { formatDuration } from '../../shared/model';
import { useNavStore } from '../../shared/nav';
import { shufflePlay } from '../../shared/playback';
import { useMusicStore } from '../../shared/store';
import { isStream } from '../../shared/types';
import { LayoutToggle, PlayActions, SectionHeading } from '../../shared/ui/Page';
import { SongList } from '../../shared/ui/SongList';
import { TrackGrid } from '../../shared/ui/TrackGrid';

import { DRIVING_LIST_URL, drivingTracks } from './playlist';
import styles from './DrivingView.module.css';

const MOSAIC = drivingTracks.slice(0, 4);
const totalSeconds = drivingTracks.reduce((sum, t) => sum + (t.duration ?? 0), 0);
const totalLabel =
  totalSeconds >= 3600
    ? `${Math.floor(totalSeconds / 3600)} hr ${Math.round((totalSeconds % 3600) / 60)} min`
    : formatDuration(totalSeconds);

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return online;
}

export function DrivingView() {
  const layout = useMusicStore((s) => s.layout);
  const online = useOnline();
  const notice = useNavStore((s) => s.notice);
  const rolling = usePlayerStore((s) => s.status === 'playing' && isStream(currentTrack(s)));

  return (
    <>
      <section className={styles.hero} data-rolling={rolling || undefined}>
        <div
          className={styles.mosaic}
          title="Double-click to shuffle"
          onDoubleClick={() => shufflePlay(drivingTracks)}
        >
          {MOSAIC.map((track) => (
            <img
              key={track.path}
              src={smallThumbnail(track.artwork ?? '')}
              alt=""
              draggable={false}
              loading="lazy"
            />
          ))}
        </div>
        <div className={styles.heroText}>
          <span className={styles.eyebrow}>Playlist · streamed from YouTube</span>
          <h1>Driving Music</h1>
          <p>
            {drivingTracks.length} songs · {totalLabel}
          </p>
          <PlayActions tracks={drivingTracks} large>
            <a
              className={styles.outbound}
              href={DRIVING_LIST_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open on YouTube <ExternalLink size={13} />
            </a>
          </PlayActions>
        </div>
        <span className={styles.lane} aria-hidden />
      </section>

      {/* Once a song has been asked for, the notice above says the same thing. */}
      {!online && !notice && (
        <div className={styles.offline} role="status">
          <WifiOff size={15} />
          You’re offline. Driving Music plays through YouTube, so it needs a connection. Your own
          files in My Music still play.
        </div>
      )}

      <SectionHeading tools={<LayoutToggle />}>Songs</SectionHeading>
      {layout === 'grid' ? (
        <TrackGrid tracks={drivingTracks} label="Driving Music" />
      ) : (
        <SongList tracks={drivingTracks} label="Driving Music" />
      )}
    </>
  );
}
