/**
 * A pan knob from -1 (left) to 1 (right), shown as L100 to R100: drag up
 * or right to turn it clockwise, double-click to centre it.
 */
import { useRef } from 'react';

import { panLabel } from './faderScale';
import styles from './Mixer.module.css';

/** Pixels of drag across the knob's whole range. */
const TRAVEL = 150;

interface Props {
  value: number;
  label: string;
  onGrab: () => (value: number) => void;
  onSet: (value: number) => void;
}

export function Knob({ value, label, onGrab, onSet }: Props) {
  const drag = useRef<{ x: number; y: number; base: number; set: (v: number) => void } | null>(
    null,
  );
  const clamp = (v: number) => Math.max(-1, Math.min(1, Math.round(v * 100) / 100));
  return (
    <div className={styles.knobBox}>
      <div
        className={styles.knob}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        aria-valuetext={panLabel(value)}
        style={{ '--turn': `${String(value * 135)}deg` } as React.CSSProperties}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, base: value, set: onGrab() };
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (!current) return;
          const moved = event.clientX - current.x - (event.clientY - current.y);
          current.set(clamp(current.base + (moved / TRAVEL) * 2));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onDoubleClick={() => {
          onSet(0);
        }}
        onKeyDown={(event) => {
          const step =
            event.key === 'ArrowRight' || event.key === 'ArrowUp'
              ? 0.05
              : event.key === 'ArrowLeft' || event.key === 'ArrowDown'
                ? -0.05
                : 0;
          if (!step) return;
          event.preventDefault();
          event.stopPropagation();
          onSet(clamp(value + step));
        }}
      />
      <span className={styles.knobValue}>{panLabel(value)}</span>
    </div>
  );
}
