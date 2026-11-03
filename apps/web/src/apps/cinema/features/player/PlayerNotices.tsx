import { AlertTriangle, ArrowLeft, RotateCw } from 'lucide-react';

import { clock } from '../../shared/time';

import styles from './Player.module.css';

interface ResumeProps {
  at: number;
  onStartOver: () => void;
}

/** Says the film carried on from where it was left, with the way back to its start. */
export function ResumeNote({ at, onStartOver }: ResumeProps) {
  return (
    <div className={styles.resume}>
      Resumed at {clock(at)}
      <button type="button" onClick={onStartOver}>
        Start over
      </button>
    </div>
  );
}

interface FailureProps {
  /** Why the film couldn't even be loaded, if that's what happened. */
  problem: string | null;
  hevc: boolean;
  onBack: () => void;
  onRetry: () => void;
}

export function FailureNotice({ problem, hevc, onBack, onRetry }: FailureProps) {
  return (
    <div className={styles.failure} role="alert">
      <AlertTriangle size={30} />
      <h2>This video can't play here</h2>
      <p>
        {problem ??
          (hevc
            ? 'It is in HEVC, which this browser can only play on a computer with HEVC hardware. Chrome on a recent Mac or Windows PC usually can.'
            : 'This browser does not support its picture or sound format. MP4 with H.264 and AAC plays everywhere.')}
      </p>
      <div>
        <button type="button" onClick={onBack}>
          <ArrowLeft size={14} /> Back
        </button>
        {!problem && (
          <button type="button" onClick={onRetry}>
            <RotateCw size={14} /> Try Again
          </button>
        )}
      </div>
    </div>
  );
}
