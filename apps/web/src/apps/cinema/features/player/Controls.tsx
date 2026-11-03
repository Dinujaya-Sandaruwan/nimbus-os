import {
  Captions,
  ListVideo,
  Maximize,
  Minimize,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { clock } from '../../shared/time';

import { KEY_HINTS } from './keys';
import type { SleepChoice } from './useSleepTimer';

import styles from './Player.module.css';

export type PanelId = 'subtitles' | 'settings' | 'chapters' | 'help';

interface IconButtonProps {
  label: string;
  /** The key that does the same, added to the tooltip. */
  hint?: string | undefined;
  onClick: () => void;
  children: ReactNode;
  className?: string;
  pressed?: boolean;
  disabled?: boolean;
}

function IconButton({
  label,
  hint,
  onClick,
  children,
  className,
  pressed,
  disabled,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={`${styles.icon} ${className ?? ''}`}
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

interface Props {
  playing: boolean;
  ended: boolean;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  fullscreen: boolean;
  panel: PanelId | null;
  subtitlesOn: boolean;
  hasChapters: boolean;
  canPip: boolean;
  sleep: SleepChoice;
  /** Seconds until a timer stops the film. */
  sleepLeft: number | null;
  onToggle: () => void;
  onSeekBy: (by: number) => void;
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
  onVolume: (volume: number) => void;
  onMute: () => void;
  onPanel: (panel: PanelId) => void;
  onPip: () => void;
  onFullscreen: () => void;
}

/** The row of buttons under the timeline. */
export function Controls({
  playing,
  ended,
  time,
  duration,
  volume,
  muted,
  fullscreen,
  panel,
  subtitlesOn,
  hasChapters,
  canPip,
  sleep,
  sleepLeft,
  onToggle,
  onSeekBy,
  onPrevious,
  onNext,
  onVolume,
  onMute,
  onPanel,
  onPip,
  onFullscreen,
}: Props) {
  const [remaining, setRemaining] = useState(false);
  const silent = muted || volume === 0;
  const VolumeIcon = silent ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className={styles.buttons}>
      <div className={styles.group}>
        <IconButton
          label={ended ? 'Play again' : playing ? 'Pause' : 'Play'}
          hint={KEY_HINTS.toggle}
          className={styles.playButton}
          onClick={onToggle}
        >
          {ended ? (
            <RotateCcw size={22} strokeWidth={2.4} />
          ) : playing ? (
            <Pause size={22} fill="currentColor" />
          ) : (
            <Play size={22} fill="currentColor" />
          )}
        </IconButton>
        {(onPrevious ?? onNext) && (
          <>
            <IconButton
              label="Previous video"
              hint={KEY_HINTS.previous}
              className={styles.wide}
              disabled={!onPrevious}
              onClick={() => onPrevious?.()}
            >
              <SkipBack size={18} />
            </IconButton>
            <IconButton
              label="Next video"
              hint={KEY_HINTS.next}
              className={styles.wide}
              disabled={!onNext}
              onClick={() => onNext?.()}
            >
              <SkipForward size={18} />
            </IconButton>
          </>
        )}
        <IconButton label="Back 10 seconds" hint={KEY_HINTS.back} onClick={() => onSeekBy(-10)}>
          <RotateCcw size={18} />
        </IconButton>
        <IconButton
          label="Forward 10 seconds"
          hint={KEY_HINTS.forward}
          onClick={() => onSeekBy(10)}
        >
          <RotateCw size={18} />
        </IconButton>
        <div className={styles.volume}>
          <IconButton label={silent ? 'Sound on' : 'Mute'} hint={KEY_HINTS.mute} onClick={onMute}>
            <VolumeIcon size={19} />
          </IconButton>
          <span className={styles.volumeSlider} title={`Volume ${Math.round(volume * 100)}%`}>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={2}
              step={0.01}
              value={volume}
              data-muted={muted || undefined}
              style={{ '--level': `${(volume / 2) * 100}%` } as React.CSSProperties}
              onChange={(event) => onVolume(Number(event.target.value))}
            />
            {/* Past this the sound is boosted, which can distort. */}
            <i aria-hidden />
          </span>
        </div>
        <button
          type="button"
          className={styles.time}
          title="Show time left or time passed"
          onClick={() => setRemaining((was) => !was)}
        >
          {remaining ? `−${clock(duration - time)}` : clock(time)}
          <span> / {clock(duration)}</span>
        </button>
        {/* After the time, so that it comes and goes without moving any other button. */}
        {sleep !== null && (
          <button
            type="button"
            className={styles.sleep}
            title={
              sleepLeft === null ? 'Stops at the end of this film' : `Stops in ${clock(sleepLeft)}`
            }
            onClick={() => onPanel('settings')}
          >
            <Moon size={13} />
            {sleepLeft !== null && <span>{clock(sleepLeft)}</span>}
          </button>
        )}
      </div>
      <div className={styles.group}>
        <IconButton
          label="Subtitles"
          hint={KEY_HINTS.subtitles}
          pressed={panel === 'subtitles'}
          className={subtitlesOn ? styles.lit : undefined}
          onClick={() => onPanel('subtitles')}
        >
          <Captions size={20} />
        </IconButton>
        {/* Always here, so the buttons either side stay put from one film to the next. */}
        <IconButton
          label={hasChapters ? 'Chapters' : 'No chapters in this video'}
          hint={hasChapters ? KEY_HINTS.chapters : undefined}
          className={styles.wide}
          pressed={panel === 'chapters'}
          disabled={!hasChapters}
          onClick={() => onPanel('chapters')}
        >
          <ListVideo size={20} />
        </IconButton>
        <IconButton
          label="Settings"
          pressed={panel === 'settings'}
          onClick={() => onPanel('settings')}
        >
          <Settings size={19} />
        </IconButton>
        {canPip && (
          <IconButton
            label="Picture in picture"
            hint={KEY_HINTS.pip}
            className={styles.wide}
            onClick={onPip}
          >
            <PictureInPicture2 size={19} />
          </IconButton>
        )}
        <IconButton
          label={fullscreen ? 'Leave full screen' : 'Full screen'}
          hint={KEY_HINTS.fullscreen}
          onClick={onFullscreen}
        >
          {fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
        </IconButton>
      </div>
    </div>
  );
}
