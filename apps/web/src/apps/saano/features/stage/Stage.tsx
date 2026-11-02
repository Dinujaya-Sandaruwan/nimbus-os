/**
 * Saano on the desktop: the cartoon figure standing at the right edge of
 * the work area, above the dock and in front of windows, with a comic
 * speech bubble over his head for whatever he is saying.
 */
import { useSaano } from '@/apps/saano/shared/store';
import { POSES, type Pose } from '@/apps/saano/shared/poses';
import { stageBounds } from '@/apps/saano/shared/layout';
import { useWorkArea } from '@/stores/layout';
import { useSettingsStore } from '@/stores/settings';

import styles from './Stage.module.css';
import { useTypewriter } from './useTypewriter';

interface StageProps {
  /** Someone clicked him. */
  onPoke: () => void;
  /** Someone asked him to go home. */
  onDismiss: () => void;
}

const POSE_NAMES = Object.keys(POSES) as Pose[];

export function Stage({ onPoke, onDismiss }: StageProps) {
  const phase = useSaano((s) => s.phase);
  const pose = useSaano((s) => s.pose);
  const speech = useSaano((s) => s.speech);
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  const bounds = stageBounds(useWorkArea());

  if (phase === 'away') return null;

  return (
    <div
      className={styles.stage}
      data-phase={phase}
      data-still={reduceMotion || undefined}
      style={{ left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height }}
    >
      {speech && <Bubble key={speech.id} text={speech.text} instant={reduceMotion} />}
      <button
        type="button"
        className={styles.figure}
        style={{ height: bounds.height }}
        onClick={onPoke}
        aria-label="Saano"
      >
        <span className={styles.body} data-pose={pose}>
          {/* Every pose stays loaded, so switching never flickers. */}
          {POSE_NAMES.map((name) => (
            <img
              key={name}
              src={POSES[name]}
              alt=""
              draggable={false}
              className={styles.pose}
              data-on={name === pose || undefined}
            />
          ))}
        </span>
      </button>
      {phase !== 'leaving' && (
        <button
          type="button"
          className={styles.dismiss}
          onClick={onDismiss}
          aria-label="Send Saano home"
          title="Send Saano home"
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 3l6 6M9 3l-6 6" />
          </svg>
        </button>
      )}
    </div>
  );
}

function Bubble({ text, instant }: { text: string; instant: boolean }) {
  const said = useTypewriter(text, instant);
  return (
    <div className={styles.bubble}>
      {/* The whole line, hidden, holds the bubble's size while the words appear. */}
      <span className={styles.sizer} aria-hidden="true">
        {text}
      </span>
      <span className={styles.said} role="status" aria-live="polite" aria-label={text}>
        {said}
      </span>
    </div>
  );
}
