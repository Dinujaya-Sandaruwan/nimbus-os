import { Pause, PictureInPicture2, Play, RotateCcw, RotateCw } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useLatest } from '@/hooks/useLatest';

import { clock } from '../../shared/time';

import styles from './PictureWindow.module.css';

interface Props {
  host: HTMLElement;
  video: HTMLVideoElement;
  playing: boolean;
  time: number;
  duration: number;
  onToggle: () => void;
  onSeekBy: (seconds: number) => void;
  onKey: (event: KeyboardEvent) => void;
  /** The subtitle line, told whether the bar is up and it should sit above it. */
  subtitles: (raised: boolean) => ReactNode;
}

/** What floats over the film in its own window: the subtitles and a small set of controls. */
export function PictureWindow({
  host,
  video,
  playing,
  time,
  duration,
  onToggle,
  onSeekBy,
  onKey,
  subtitles,
}: Props) {
  const [hovering, setHovering] = useState(false);
  const latest = useLatest({ onToggle, onKey });

  // The video is still React's child of the main window, so its events never reach this portal.
  useEffect(() => {
    const doc = host.ownerDocument;
    const onClick = (event: MouseEvent) => {
      // A picture given another shape leaves bars of the host showing: they act as the picture.
      if (event.target === video || event.target === host) latest.current.onToggle();
    };
    const onKeyDown = (event: KeyboardEvent) => latest.current.onKey(event);
    const onEnter = () => setHovering(true);
    const onLeave = () => setHovering(false);
    host.addEventListener('click', onClick);
    host.addEventListener('pointerenter', onEnter);
    host.addEventListener('pointerleave', onLeave);
    doc.addEventListener('keydown', onKeyDown);
    return () => {
      host.removeEventListener('click', onClick);
      host.removeEventListener('pointerenter', onEnter);
      host.removeEventListener('pointerleave', onLeave);
      doc.removeEventListener('keydown', onKeyDown);
    };
  }, [host, video, latest]);

  const barUp = hovering || !playing;
  const played = duration > 0 ? (time / duration) * 100 : 0;
  return createPortal(
    <>
      {subtitles(barUp)}
      <div className={styles.bar} data-up={barUp || undefined}>
        <div className={styles.track}>
          <i style={{ width: `${played}%` }} />
        </div>
        <div className={styles.buttons}>
          <button type="button" title="Back 10 seconds" onClick={() => onSeekBy(-10)}>
            <RotateCcw size={16} />
          </button>
          <button type="button" title={playing ? 'Pause' : 'Play'} onClick={onToggle}>
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" title="Forward 10 seconds" onClick={() => onSeekBy(10)}>
            <RotateCw size={16} />
          </button>
          <span>
            {clock(time)} / {clock(duration)}
          </span>
        </div>
      </div>
    </>,
    host,
  );
}

/** Left in the player while the film is away, with the way to call it back. */
export function PictureAway({ onBringBack }: { onBringBack: () => void }) {
  return (
    <div className={styles.away}>
      <PictureInPicture2 size={34} strokeWidth={1.5} />
      <p>Playing in a separate window</p>
      <button type="button" onClick={onBringBack}>
        Bring Back
      </button>
    </div>
  );
}
