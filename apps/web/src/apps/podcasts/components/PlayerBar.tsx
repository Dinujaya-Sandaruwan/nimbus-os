import {
  Moon,
  Pause,
  Play,
  Podcast,
  RotateCcw,
  RotateCw,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';

import { Slider } from '@/components/controls/Slider';
import { openContextMenu } from '@/shell/menu/context-menu';
import { seek, setVolume, skip, togglePlay, usePlayerStore } from '@/stores/player';

import { chapterAt, type Chapter } from '../feeds/extras';
import { usePlayback, type SleepTimer } from '../library/playback';
import { useLibrary, type EpisodeRef } from '../library/store';
import pages from '../Pages.module.css';
import styles from '../Podcasts.module.css';

import { Artwork } from './Artwork';
import { formatTime } from './format';
import { sleepMenu, speedLabel, speedMenu } from './player-menus';

/** "12:30" left on the sleep timer, ticking. */
function useSleepLeft(sleep: SleepTimer): string | null {
  const [now, setNow] = useState(() => Date.now());
  const at = sleep?.kind === 'at' ? sleep.endsAt : null;
  useEffect(() => {
    if (at === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [at]);
  if (!sleep) return null;
  if (sleep.kind === 'episode') return 'End';
  return formatTime(Math.max(0, (sleep.endsAt - now) / 1000));
}

function Scrubber({ chapters }: { chapters: Chapter[] }) {
  const time = usePlayerStore((s) => s.time);
  const duration = usePlayerStore((s) => s.duration);
  // While dragging, show where the thumb is rather than the audio position.
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? time;
  const commit = () => {
    if (dragging !== null) seek(dragging);
    setDragging(null);
  };
  return (
    <div className={styles.scrubber}>
      <time>{formatTime(shown)}</time>
      <div className={styles.scrubberTrack}>
        <input
          type="range"
          aria-label="Position"
          min={0}
          max={duration || 1}
          step={1}
          value={Math.min(shown, duration || 1)}
          disabled={!duration}
          style={{ '--progress': `${duration ? (shown / duration) * 100 : 0}%` } as CSSProperties}
          onChange={(event) => setDragging(Number(event.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
        />
        {duration > 0 &&
          chapters.map((chapter) =>
            chapter.start > 0 && chapter.start < duration ? (
              <span
                key={chapter.start}
                className={styles.chapterTick}
                style={{ left: `${(chapter.start / duration) * 100}%` }}
                aria-hidden
              />
            ) : null,
          )}
      </div>
      <time>-{formatTime(Math.max(0, duration - shown))}</time>
    </div>
  );
}

/**
 * The now-playing bar: skip back and forward, play, the episode with its
 * position and chapter, speed, sleep timer and volume.
 */
export function PlayerBar({
  chapters,
  onOpen,
}: {
  chapters: Chapter[];
  onOpen: (ref: EpisodeRef) => void;
}) {
  const current = usePlayback((s) => s.current);
  const sleep = usePlayback((s) => s.sleep);
  const status = usePlayerStore((s) => s.status);
  const playerRate = usePlayerStore((s) => s.rate);
  const savedRate = useLibrary((s) => s.settings.rate);
  // The next episode starts at the saved speed, whatever the player was last set to.
  const rate = current ? playerRate : savedRate;
  const volume = usePlayerStore((s) => s.volume);
  const time = usePlayerStore((s) => s.time);
  const { skipBack, skipForward } = useLibrary((s) => s.settings);
  const sleepLeft = useSleepLeft(sleep);
  const playing = status === 'playing' || status === 'loading';
  const chapter = chapterAt(chapters, time);
  const VolumeIcon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className={styles.player}>
      <div className={styles.transport}>
        <button
          type="button"
          aria-label={`Back ${skipBack} seconds`}
          title={`Back ${skipBack} seconds`}
          disabled={!current}
          onClick={() => skip(-skipBack)}
        >
          <RotateCcw size={17} />
          <small>{skipBack}</small>
        </button>
        <button
          type="button"
          className={styles.playButton}
          aria-label={playing ? 'Pause' : 'Play'}
          title={playing ? 'Pause' : 'Play'}
          disabled={!current}
          onClick={togglePlay}
        >
          {playing ? (
            <Pause size={22} fill="currentColor" />
          ) : (
            <Play size={22} fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          aria-label={`Forward ${skipForward} seconds`}
          title={`Forward ${skipForward} seconds`}
          disabled={!current}
          onClick={() => skip(skipForward)}
        >
          <RotateCw size={17} />
          <small>{skipForward}</small>
        </button>
      </div>

      <div className={styles.lcd} data-empty={!current || undefined}>
        {current ? (
          <>
            <button
              type="button"
              className={styles.lcdArt}
              title="Episode details"
              onClick={() => onOpen(current)}
            >
              <Artwork
                src={chapter?.image ?? current.episode.artwork ?? current.show.artwork}
                name={current.show.title}
                size={40}
              />
            </button>
            <div className={styles.lcdInfo}>
              <strong>{current.episode.title}</strong>
              <span>
                {chapter ? `${chapter.title} — ${current.show.title}` : current.show.title}
              </span>
              <Scrubber chapters={chapters} />
            </div>
          </>
        ) : (
          <Podcast size={22} />
        )}
      </div>

      <div className={styles.playerExtras}>
        <button
          type="button"
          className={pages.chip}
          title="Playback speed"
          aria-label={`Playback speed ${speedLabel(rate)}`}
          onClick={(event) => openContextMenu(event, speedMenu())}
        >
          {speedLabel(rate)}
        </button>
        <button
          type="button"
          className={pages.chip}
          data-active={sleep ? true : undefined}
          title="Sleep timer"
          aria-label={sleepLeft ? `Sleep timer, ${sleepLeft}` : 'Sleep timer'}
          onClick={(event) => openContextMenu(event, sleepMenu())}
        >
          <Moon size={13} />
          {sleepLeft && <span>{sleepLeft}</span>}
        </button>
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
    </div>
  );
}
