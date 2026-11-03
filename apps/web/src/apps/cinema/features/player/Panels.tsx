import { Check, Image as ImageIcon, Moon, Repeat, Activity, Keyboard } from 'lucide-react';
import { useEffect, useState } from 'react';

import type { Chapter, FilmMeta } from '../../shared/film';
import { usePrefs, type PictureFit } from '../../shared/prefs';
import { chapterAt, clock } from '../../shared/time';

import { KEY_HELP, SPEEDS, type LoopRange } from './keys';
import styles from './Panels.module.css';

const FITS: { id: PictureFit; label: string }[] = [
  { id: 'fit', label: 'Fit' },
  { id: 'fill', label: 'Fill' },
  { id: 'stretch', label: 'Stretch' },
];

/** Minutes, or 'end' for the end of the film. */
export type SleepChoice = number | 'end' | null;

const SLEEPS: { id: SleepChoice; label: string }[] = [
  { id: null, label: 'Off' },
  { id: 15, label: '15 min' },
  { id: 30, label: '30 min' },
  { id: 60, label: '1 hr' },
  { id: 'end', label: 'End of film' },
];

interface SettingsProps {
  speed: number;
  onSpeed: (speed: number) => void;
  loop: LoopRange;
  onLoop: () => void;
  sleep: SleepChoice;
  onSleep: (choice: SleepChoice) => void;
  saving: boolean;
  onScreenshot: () => void;
  onStats: () => void;
  onHelp: () => void;
  audioTracks: { id: string; label: string; enabled: boolean }[];
  onAudioTrack: (id: string) => void;
}

export function SettingsPanel({
  speed,
  onSpeed,
  loop,
  onLoop,
  sleep,
  onSleep,
  saving,
  onScreenshot,
  onStats,
  onHelp,
  audioTracks,
  onAudioTrack,
}: SettingsProps) {
  const fit = usePrefs((state) => state.fit);
  const update = usePrefs((state) => state.update);
  const loopLabel =
    loop.a === null
      ? 'Set loop start'
      : loop.b === null
        ? `Set loop end (from ${clock(loop.a)})`
        : `Clear loop (${clock(loop.a)} to ${clock(loop.b)})`;

  return (
    <div className={styles.panelBody}>
      <h3>Speed</h3>
      <div className={styles.chips}>
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={speed === value}
            onClick={() => onSpeed(value)}
          >
            {value === 1 ? 'Normal' : `${value}×`}
          </button>
        ))}
      </div>
      <h3>Picture</h3>
      <div className={styles.chips}>
        {FITS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={fit === id}
            onClick={() => update({ fit: id })}
          >
            {label}
          </button>
        ))}
      </div>
      {audioTracks.length > 1 && (
        <>
          <h3>Sound</h3>
          <div className={styles.chips}>
            {audioTracks.map((track) => (
              <button
                key={track.id}
                type="button"
                aria-pressed={track.enabled}
                onClick={() => onAudioTrack(track.id)}
              >
                {track.label}
              </button>
            ))}
          </div>
        </>
      )}
      <h3>
        <Moon size={12} /> Stop playing after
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
      <h3>Chapters</h3>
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
      <h3>Keyboard keys</h3>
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
  video: HTMLVideoElement | null;
  meta: FilmMeta | null;
  bufferedTo: number;
  time: number;
}

/** A readout for when something looks wrong: what's playing and how it's keeping up. */
export function StatsOverlay({ video, meta, bufferedTo, time }: StatsProps) {
  const [quality, setQuality] = useState({ dropped: 0, total: 0 });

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

  const rows: [string, string][] = [
    ['Picture', video ? `${video.videoWidth} × ${video.videoHeight}` : 'None'],
    ['Format', meta?.codec ? meta.codec.toUpperCase() : 'Not known'],
    ['Loaded ahead', `${Math.max(0, Math.round(bufferedTo - time))} s`],
    ['Frames dropped', `${quality.dropped} of ${quality.total}`],
  ];
  return (
    <dl className={styles.stats}>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
