import { Check, Image as ImageIcon, Moon, Repeat, Activity, Keyboard } from 'lucide-react';
import { useEffect, useState } from 'react';

import { fs } from '@/system/fs';

import type { Chapter, FilmMeta, FilmSource } from '../../shared/film';
import { chapterAt, clock } from '../../shared/time';

import { KEY_HELP, SPEEDS, type LoopRange } from './keys';
import { NarrowExtras, type NarrowExtrasProps } from './NarrowExtras';
import { PanelSlider } from './PanelSlider';
import styles from './Panels.module.css';
import { PictureControls } from './PictureControls';
import type { PictureLook } from './pictureLook';
import { SoundControls } from './SoundControls';
import { bitrateLabel, containerOf } from './stats';
import type { SleepChoice } from './useSleepTimer';

const SLEEPS: { id: SleepChoice; label: string }[] = [
  { id: null, label: 'Off' },
  { id: 15, label: '15 min' },
  { id: 30, label: '30 min' },
  { id: 60, label: '1 hr' },
  { id: 'end', label: 'End of film' },
];

export interface SettingsProps {
  speed: number;
  onSpeed: (speed: number) => void;
  look: PictureLook;
  onLook: (look: PictureLook) => void;
  loop: LoopRange;
  onLoop: () => void;
  sleep: SleepChoice;
  /** Seconds until a timer stops the film. */
  sleepLeft: number | null;
  onSleep: (choice: SleepChoice) => void;
  saving: boolean;
  onScreenshot: () => void;
  onStats: () => void;
  onHelp: () => void;
  audioTracks: { id: string; label: string; enabled: boolean }[];
  onAudioTrack: (id: string) => void;
  audioDelay: number;
  onAudioDelay: (seconds: number) => void;
  narrow: NarrowExtrasProps;
}

export function SettingsPanel({
  speed,
  onSpeed,
  look,
  onLook,
  loop,
  onLoop,
  sleep,
  sleepLeft,
  onSleep,
  saving,
  onScreenshot,
  onStats,
  onHelp,
  audioTracks,
  onAudioTrack,
  audioDelay,
  onAudioDelay,
  narrow,
}: SettingsProps) {
  const loopLabel =
    loop.a === null
      ? 'Set loop start'
      : loop.b === null
        ? `Set loop end (from ${clock(loop.a)})`
        : `Clear loop (${clock(loop.a)} to ${clock(loop.b)})`;

  return (
    <div className={styles.panelBody}>
      <NarrowExtras {...narrow} />
      <h3>Speed</h3>
      <div className={styles.speeds}>
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-label={value === 1 ? 'Normal speed' : undefined}
            aria-pressed={speed === value}
            onClick={() => onSpeed(value)}
          >
            {value}×
          </button>
        ))}
      </div>
      <PanelSlider
        label="Custom"
        shown={`${speed}×`}
        value={speed}
        min={0.25}
        max={4}
        step={0.05}
        onChange={onSpeed}
      />
      <PictureControls look={look} onLook={onLook} />
      <SoundControls
        tracks={audioTracks}
        onTrack={onAudioTrack}
        delay={audioDelay}
        onDelay={onAudioDelay}
      />
      <h3>
        <Moon size={12} /> Stop playing after
        {sleepLeft !== null && <span className={styles.sleepLeft}>{clock(sleepLeft)} left</span>}
      </h3>
      <div className={styles.chips}>
        {SLEEPS.map(({ id, label }) => (
          <button key={label} type="button" aria-pressed={sleep === id} onClick={() => onSleep(id)}>
            {label}
          </button>
        ))}
      </div>
      <hr />
      <button type="button" className={styles.rowButton} onClick={onLoop}>
        <Repeat size={15} /> {loopLabel}
      </button>
      <button
        type="button"
        className={styles.rowButton}
        aria-busy={saving}
        disabled={saving}
        onClick={onScreenshot}
      >
        {saving ? <span className={styles.smallSpinner} /> : <ImageIcon size={15} />} Save a picture
        of this frame
      </button>
      <button type="button" className={styles.rowButton} onClick={onStats}>
        <Activity size={15} /> Playback details
      </button>
      <button type="button" className={styles.rowButton} onClick={onHelp}>
        <Keyboard size={15} /> Keyboard keys
      </button>
    </div>
  );
}

interface ChaptersProps {
  chapters: Chapter[];
  time: number;
  onPick: (start: number) => void;
}

export function ChaptersPanel({ chapters, time, onPick }: ChaptersProps) {
  const current = chapterAt(chapters, time);
  return (
    <div className={styles.panelBody}>
      <div className={styles.rows}>
        {chapters.map((chapter) => (
          <button
            key={chapter.start}
            type="button"
            className={styles.rowButton}
            aria-current={chapter === current || undefined}
            onClick={() => onPick(chapter.start)}
          >
            <span className={styles.rowTick}>{chapter === current && <Check size={14} />}</span>
            <span className={styles.rowLabel}>{chapter.title}</span>
            <time>{clock(chapter.start)}</time>
          </button>
        ))}
      </div>
    </div>
  );
}

export function HelpPanel() {
  return (
    <div className={styles.panelBody}>
      <dl className={styles.keys}>
        {KEY_HELP.map(({ keys, what }) => (
          <div key={keys}>
            <dt>{keys}</dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

interface StatsProps {
  film: FilmSource;
  video: HTMLVideoElement | null;
  meta: FilmMeta | null;
  bufferedTo: number;
  time: number;
}

/** How big the film's file is, once it's known. */
function useFileSize(film: FilmSource): number | null {
  const [stated, setStated] = useState<{ path: string; size: number } | null>(null);
  const { path } = film;

  useEffect(() => {
    if (!path) return undefined;
    const run = { cancelled: false };
    fs.stat(path)
      .then((entry) => {
        if (!run.cancelled && entry) setStated({ path, size: entry.size });
      })
      .catch(() => undefined);
    return () => {
      run.cancelled = true;
    };
  }, [path]);

  if (film.file) return film.file.size;
  return stated?.path === path ? stated.size : null;
}

/** A readout for when something looks wrong: what's playing and how it's keeping up. */
export function StatsOverlay({ film, video, meta, bufferedTo, time }: StatsProps) {
  const [quality, setQuality] = useState({ dropped: 0, total: 0 });
  const size = useFileSize(film);

  useEffect(() => {
    if (!video) return undefined;
    const read = () => {
      const now = video.getVideoPlaybackQuality();
      setQuality({ dropped: now.droppedVideoFrames, total: now.totalVideoFrames });
    };
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, [video]);

  // Only what's known. The sound's codec isn't: neither the packed facts nor the browser say.
  const name = film.file?.name ?? film.path ?? '';
  const rows: [string, string | null][] = [
    ['Picture', video?.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : null],
    ['Video codec', meta?.codec ? meta.codec.toUpperCase() : null],
    ['Container', containerOf(name)],
    ['Average bitrate', bitrateLabel(size, video?.duration ?? 0)],
    ['Loaded ahead', `${Math.max(0, Math.round(bufferedTo - time))} s`],
    ['Frames dropped', `${quality.dropped} of ${quality.total}`],
  ];
  return (
    <dl className={styles.stats}>
      {rows.map(([label, value]) =>
        value === null ? null : (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ),
      )}
    </dl>
  );
}
