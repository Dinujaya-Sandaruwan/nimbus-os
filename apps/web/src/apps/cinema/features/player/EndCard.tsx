import { ArrowLeft, Play, RotateCcw, SkipForward } from 'lucide-react';

import { posterPath, type FilmSource } from '../../shared/film';
import { usePicture } from '../../shared/usePicture';

import styles from './EndCard.module.css';

interface UpNextProps {
  next: FilmSource;
  seconds: number;
  onPlay: () => void;
  onCancel: () => void;
}

/** The next video counting down, while there's still time to stop it. */
export function UpNextCard({ next, seconds, onPlay, onCancel }: UpNextProps) {
  const poster = usePicture(next.path ? posterPath(next.path) : null);
  return (
    <div className={styles.upNext} role="status">
      <div className={styles.upNextPoster}>{poster && <img src={poster} alt="" />}</div>
      <div className={styles.upNextText}>
        <span>
          Starting in {seconds} {seconds === 1 ? 'second' : 'seconds'}
        </span>
        <strong>{next.title}</strong>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={onPlay}>
            <Play size={14} fill="currentColor" /> Play Now
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

interface FinishedProps {
  title: string;
  poster: string | null;
  next?: FilmSource | undefined;
  onReplay: () => void;
  onNext: () => void;
  onBack: () => void;
}

/** The end of a video with nothing counting down: what the last frame would otherwise leave out. */
export function Finished({ title, poster, next, onReplay, onNext, onBack }: FinishedProps) {
  return (
    <div className={styles.finished}>
      {poster && <img className={styles.poster} src={poster} alt="" />}
      <span>Finished</span>
      <h2>{title}</h2>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={onReplay}>
          <RotateCcw size={15} /> Replay
        </button>
        {next && (
          <button type="button" onClick={onNext}>
            <SkipForward size={15} /> Play Next
          </button>
        )}
        <button type="button" onClick={onBack}>
          <ArrowLeft size={15} /> Back to Library
        </button>
      </div>
    </div>
  );
}
