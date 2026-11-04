/** The controls every part of Music shares: transport, scrubber, volume and heart. */
import {
  Heart,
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
  usePlayerStore,
} from '@/stores/player';

import { formatDuration } from '../model';
import { toggleMute, toggleSourceShuffle } from '../playback';
import { toggleFavourite, useMusicStore } from '../store';
import { useDelayed } from '../usePending';

import { Spinner } from './Spinner';
import styles from './Transport.module.css';

const REPEAT_LABEL = { off: 'Repeat is off', all: 'Repeat all', one: 'Repeat one' } as const;

/** Shows a ring on the button while the song loads, and ignores clicks until it has. */
export function PlayPause({ size = 40 }: { size?: number }) {
  const status = usePlayerStore((s) => s.status);
  const hasTrack = usePlayerStore((s) => currentTrack(s) !== null);
  const loading = status === 'loading';
  const showing = useDelayed(loading);
  const playing = status === 'playing' || loading;
  const icon = Math.round(size * 0.46);
  return (
    <button
      type="button"
      className={styles.play}
      style={{ width: size, height: size }}
      aria-label={playing ? 'Pause' : 'Play'}
      aria-busy={loading}
      title={playing ? 'Pause' : 'Play'}
      disabled={!hasTrack}
      onClick={() => {
        if (!loading) togglePlay();
      }}
    >
      {playing ? (
        <Pause size={icon} fill="currentColor" strokeWidth={0} />
      ) : (
        <Play size={icon} fill="currentColor" strokeWidth={0} className={styles.playIcon} />
      )}
      {showing && <Spinner size={size} className={styles.playRing} />}
    </button>
  );
}

export function ShuffleButton({ size = 16 }: { size?: number }) {
  const shuffle = usePlayerStore((s) => s.shuffle);
  return (
    <button
      type="button"
      className={styles.mode}
      aria-label="Shuffle"
      aria-pressed={shuffle}
      title={shuffle ? 'Shuffle is on' : 'Shuffle is off'}
      onClick={toggleSourceShuffle}
    >
      <Shuffle size={size} />
    </button>
  );
}

export function RepeatButton({ size = 16 }: { size?: number }) {
  const repeat = usePlayerStore((s) => s.repeat);
  return (
    <button
      type="button"
      className={styles.mode}
      aria-label={REPEAT_LABEL[repeat]}
      aria-pressed={repeat !== 'off'}
      title={REPEAT_LABEL[repeat]}
      onClick={cycleRepeat}
    >
      {repeat === 'one' ? <Repeat1 size={size} /> : <Repeat size={size} />}
    </button>
  );
}

export function Transport({
  size = 40,
  modes = true,
}: {
  /** Size of the play button; the rest follow it. */
  size?: number;
  modes?: boolean;
}) {
  const hasTrack = usePlayerStore((s) => currentTrack(s) !== null);
  const skip = Math.round(size * 0.46);
  const mode = Math.max(15, Math.round(size * 0.36));
  return (
    <div className={styles.transport} data-large={size > 48 || undefined}>
      {modes && <ShuffleButton size={mode} />}
      <button
        type="button"
        className={styles.skip}
        aria-label="Previous"
        title="Previous"
        disabled={!hasTrack}
        onClick={previous}
      >
        <SkipBack size={skip} fill="currentColor" />
      </button>
      <PlayPause size={size} />
      <button
        type="button"
        className={styles.skip}
        aria-label="Next"
        title="Next"
        disabled={!hasTrack}
        onClick={next}
      >
        <SkipForward size={skip} fill="currentColor" />
      </button>
      {modes && <RepeatButton size={mode} />}
    </div>
  );
}

export function Scrubber({ times = true }: { times?: boolean }) {
  const time = usePlayerStore((s) => s.time);
  const duration = usePlayerStore((s) => s.duration);
  // While dragging, show where the thumb is rather than the song's position.
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? time;
  const commit = () => {
    if (dragging !== null) seek(dragging);
    setDragging(null);
  };
  return (
    <div className={styles.scrubber}>
      {times && <time>{formatDuration(shown)}</time>}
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
        onPointerUp={commit}
        onKeyUp={commit}
      />
      {times && <time>-{formatDuration(Math.max(0, duration - shown))}</time>}
    </div>
  );
}

/** The speaker that shows how loud Music is. */
export function VolumeIcon() {
  const volume = usePlayerStore((s) => s.volume);
  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  return <Icon size={16} />;
}

export function Volume() {
  const volume = usePlayerStore((s) => s.volume);
  return (
    <div className={styles.volume}>
      <button
        type="button"
        className={styles.mode}
        aria-label={volume === 0 ? 'Unmute' : 'Mute'}
        aria-pressed={volume === 0}
        title={volume === 0 ? 'Unmute' : 'Mute'}
        onClick={toggleMute}
      >
        <VolumeIcon />
      </button>
      <Slider variant="thin" label="Volume" value={volume} onChange={setVolume} />
    </div>
  );
}

export function FavouriteButton({ path, size = 15 }: { path: string; size?: number }) {
  const favourite = useMusicStore((s) => s.favourites[path] !== undefined);
  return (
    <button
      type="button"
      className={styles.heart}
      aria-label={favourite ? 'Remove from Favourites' : 'Add to Favourites'}
      aria-pressed={favourite}
      title={favourite ? 'Remove from Favourites' : 'Add to Favourites'}
      data-on={favourite || undefined}
      onClick={(event) => {
        event.stopPropagation();
        toggleFavourite(path);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <Heart size={size} fill={favourite ? 'currentColor' : 'none'} />
    </button>
  );
}
