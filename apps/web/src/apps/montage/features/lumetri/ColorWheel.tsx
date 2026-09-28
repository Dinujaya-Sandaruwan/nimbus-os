/**
 * A Lumetri colour wheel: drag the puck away from the centre to tint
 * towards that hue, double-click to take the tint off. Arrow keys nudge it.
 */
import { useRef } from 'react';

import styles from './LumetriColor.module.css';
import { wheelColor, wheelPoint, type WheelPoint } from './grade';

interface Props {
  label: string;
  value: readonly number[];
  size: number;
  disabled?: boolean;
  /** Called as a drag starts; its result takes each colour of the drag. */
  onDrag: () => (rgb: number[]) => void;
  onSet: (rgb: number[]) => void;
}

const WHITE = [1, 1, 1];
const NUDGE = 0.04;

export function ColorWheel({ label, value, size, disabled, onDrag, onSet }: Props) {
  const drag = useRef<((rgb: number[]) => void) | null>(null);
  const dragging = useRef(false);
  const point = wheelPoint(value);
  const x = Math.cos(point.angle * 2 * Math.PI) * point.radius;
  const y = Math.sin(point.angle * 2 * Math.PI) * point.radius;

  const pointAt = (event: React.PointerEvent<HTMLDivElement>): WheelPoint => {
    const box = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - box.left) / (box.width / 2) - 1;
    const dy = (event.clientY - box.top) / (box.height / 2) - 1;
    return { angle: Math.atan2(dy, dx) / (2 * Math.PI), radius: Math.min(1, Math.hypot(dx, dy)) };
  };

  const nudge = (nx: number, ny: number) => {
    const px = x + nx;
    const py = y + ny;
    const radius = Math.min(1, Math.hypot(px, py));
    onSet(
      radius < NUDGE / 2
        ? WHITE
        : wheelColor({ angle: Math.atan2(py, px) / (2 * Math.PI), radius }),
    );
  };

  return (
    <div className={styles.wheelBox}>
      <div
        className={styles.wheel}
        style={{ width: size, height: size }}
        role="slider"
        aria-label={label}
        aria-valuetext={
          point.radius === 0
            ? 'Neutral'
            : `Hue ${String(Math.round(point.angle * 360))}°, ${String(Math.round(point.radius * 100))}%`
        }
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          // The step starts once the puck moves, so a double-click to reset is one step.
          dragging.current = true;
        }}
        onPointerMove={(event) => {
          if (!dragging.current) return;
          drag.current ??= onDrag();
          drag.current(wheelColor(pointAt(event)));
        }}
        onPointerUp={() => {
          dragging.current = false;
          drag.current = null;
        }}
        onPointerCancel={() => {
          dragging.current = false;
          drag.current = null;
        }}
        onDoubleClick={() => {
          if (!disabled) onSet(WHITE);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          const moves: Record<string, [number, number]> = {
            ArrowLeft: [-NUDGE, 0],
            ArrowRight: [NUDGE, 0],
            ArrowUp: [0, -NUDGE],
            ArrowDown: [0, NUDGE],
          };
          const move = moves[event.key];
          if (move) {
            event.preventDefault();
            event.stopPropagation();
            nudge(...move);
          } else if (event.key === 'Delete' || event.key === 'Backspace') {
            event.preventDefault();
            event.stopPropagation();
            onSet(WHITE);
          }
        }}
      >
        <span
          className={styles.puck}
          style={{ left: `${String(50 + x * 50)}%`, top: `${String(50 + y * 50)}%` }}
        />
      </div>
      <span className={styles.wheelLabel}>{label}</span>
    </div>
  );
}
