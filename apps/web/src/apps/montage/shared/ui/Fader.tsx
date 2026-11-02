/**
 * A vertical fader in dB: drag the cap, click the throw to jump there,
 * use the arrow keys for 1 dB steps, or double-click for 0 dB. The level
 * shows below it and can be typed.
 */
import { useRef, useState } from 'react';

import { faderDb, faderPosition, formatDb, parseDb } from './faderScale';
import styles from './Mixer.module.css';

interface Props {
  db: number;
  label: string;
  /** Starts a drag; the returned function sets each level it moves through. */
  onGrab: () => (db: number) => void;
  onSet: (db: number) => void;
  /** Drawn beside the throw, e.g. a level meter. */
  children?: React.ReactNode;
}

export function Fader({ db, label, onGrab, onSet, children }: Props) {
  const throwRef = useRef<HTMLDivElement>(null);
  const drag = useRef<((db: number) => void) | null>(null);
  const [text, setText] = useState<string | null>(null);
  const at = (event: React.PointerEvent) => {
    const rect = throwRef.current?.getBoundingClientRect();
    if (!rect?.height) return db;
    return faderDb(1 - (event.clientY - rect.top) / rect.height);
  };

  return (
    <div className={styles.fader}>
      <div className={styles.faderBody}>
        <div
          ref={throwRef}
          className={styles.throw}
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={-96}
          aria-valuemax={6}
          aria-valuenow={db}
          aria-valuetext={`${formatDb(db)} dB`}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = onGrab();
            drag.current(at(event));
          }}
          onPointerMove={(event) => {
            drag.current?.(at(event));
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onDoubleClick={() => {
            onSet(0);
          }}
          onKeyDown={(event) => {
            const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
            if (!step) return;
            event.preventDefault();
            event.stopPropagation();
            onSet(Math.min(6, Math.max(-96, Math.round(db) + step)));
          }}
        >
          <div className={styles.zero} style={{ bottom: `${String(faderPosition(0) * 100)}%` }} />
          <div className={styles.cap} style={{ bottom: `${String(faderPosition(db) * 100)}%` }} />
        </div>
        {children}
      </div>
      <input
        className={styles.level}
        aria-label={`${label} in dB`}
        value={text ?? formatDb(db)}
        onFocus={(event) => {
          setText(formatDb(db));
          event.currentTarget.select();
        }}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onBlur={() => {
          const value = text === null ? null : parseDb(text);
          if (value !== null) onSet(value);
          setText(null);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            setText(null);
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}
