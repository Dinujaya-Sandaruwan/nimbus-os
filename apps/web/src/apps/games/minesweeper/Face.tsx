import { useId } from 'react';

import type { Mood } from './model';
import styles from './Minesweeper.module.css';

const LABELS: Record<Mood, string> = {
  smile: 'New game',
  worried: 'New game',
  cool: 'Cleared! New game',
  dead: 'Boom! New game',
};

/** The round status face over the board; clicking it starts a new game. */
export function FaceButton({ mood, onClick }: { mood: Mood; onClick: () => void }) {
  const id = `${useId().replace(/:/g, '')}-face`;
  return (
    <button
      type="button"
      className={styles.face}
      aria-label={LABELS[mood]}
      title={LABELS[mood]}
      // Keeps focus off the button, so Space and Enter still reach the board.
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <svg viewBox="0 0 40 40" width="28" height="28" aria-hidden>
        <defs>
          <radialGradient id={id} cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" stopColor="#fff6c2" />
            <stop offset="0.45" stopColor="#ffd84a" />
            <stop offset="1" stopColor="#e8a412" />
          </radialGradient>
        </defs>
        <circle cx="20" cy="20" r="17" fill={`url(#${id})`} stroke="#8a5a00" strokeWidth="1.6" />
        <ellipse cx="14" cy="11" rx="5" ry="2.6" fill="#fff" opacity="0.55" />
        <Features mood={mood} />
      </svg>
    </button>
  );
}

function Features({ mood }: { mood: Mood }) {
  const ink = '#3b2400';
  switch (mood) {
    case 'cool':
      return (
        <>
          <path
            d="M7 16h26l-1.5 5.5a4 4 0 0 1-4 3h-3.5a3.5 3.5 0 0 1-3.3-2.4L20 20l-.7 2.1A3.5 3.5 0 0 1 16 24.5h-3.5a4 4 0 0 1-4-3z"
            fill="#141414"
          />
          <path
            d="M10 17.5h5M24 17.5h5"
            stroke="#fff"
            strokeOpacity="0.5"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M13 28.5q7 5 14 0"
            fill="none"
            stroke={ink}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
    case 'dead':
      return (
        <>
          <path
            d="M11.5 13.5l5 5m0-5l-5 5M23.5 13.5l5 5m0-5l-5 5"
            stroke={ink}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M13 30q7-5 14 0"
            fill="none"
            stroke={ink}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      );
    case 'worried':
      return (
        <>
          <circle cx="14" cy="16" r="2.6" fill={ink} />
          <circle cx="26" cy="16" r="2.6" fill={ink} />
          <path
            d="M10.5 11.5l5-1.5M29.5 11.5l-5-1.5"
            stroke={ink}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <ellipse cx="20" cy="28" rx="3" ry="3.6" fill={ink} />
        </>
      );
    default:
      return (
        <>
          <ellipse cx="14" cy="16" rx="2.2" ry="2.8" fill={ink} />
          <ellipse cx="26" cy="16" rx="2.2" ry="2.8" fill={ink} />
          <path
            d="M12 25q8 7 16 0"
            fill="none"
            stroke={ink}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      );
  }
}

/** A three-digit red LED readout, like the counters on an old console. */
export function Led({ label, value }: { label: string; value: number }) {
  const shown =
    value < 0
      ? `-${String(Math.min(99, -value)).padStart(2, '0')}`
      : String(value).padStart(3, '0');
  return (
    <div className={styles.led} aria-label={`${label}: ${value}`}>
      <span className={styles.ledLabel}>{label}</span>
      <span className={styles.ledDigits}>
        <span className={styles.ledGhost} aria-hidden>
          888
        </span>
        <span className={styles.ledValue}>{shown}</span>
      </span>
    </div>
  );
}
