import { useRef, type ReactNode } from 'react';

import styles from './Slider.module.css';

interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  /** Called when the user lets go (pointer up or after a key press). */
  onCommit?: () => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  /** Icon drawn inside the filled part of the track ("pill" style only). */
  icon?: ReactNode;
  variant?: 'pill' | 'thin';
  disabled?: boolean;
}

/**
 * A pointer- and keyboard-accessible slider. The "pill" variant is the
 * thick frosted track of the Control Center; "thin" suits settings forms.
 */
export function Slider({
  value,
  onChange,
  onCommit,
  min = 0,
  max = 1,
  step = 0.01,
  label,
  icon,
  variant = 'thin',
  disabled = false,
}: SliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const fraction = (Math.min(max, Math.max(min, value)) - min) / (max - min);

  const valueAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect) return value;
    const raw = min + ((clientX - rect.left) / rect.width) * (max - min);
    const stepped = Math.round(raw / step) * step;
    return Math.min(max, Math.max(min, stepped));
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    onChange(valueAt(event.clientX));
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) onChange(valueAt(event.clientX));
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const big = (max - min) / 10;
    const delta: Record<string, number> = {
      ArrowRight: step,
      ArrowUp: step,
      ArrowLeft: -step,
      ArrowDown: -step,
      PageUp: big,
      PageDown: -big,
    };
    if (event.key === 'Home') onChange(min);
    else if (event.key === 'End') onChange(max);
    else if (event.key in delta)
      onChange(Math.min(max, Math.max(min, value + (delta[event.key] ?? 0))));
    else return;
    event.preventDefault();
    onCommit?.();
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) onCommit?.();
  };

  return (
    <div
      ref={trackRef}
      className={styles.track}
      data-variant={variant}
      data-disabled={disabled || undefined}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number(value.toFixed(2))}
      aria-disabled={disabled || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onKeyDown={onKeyDown}
      style={{ '--fraction': fraction } as React.CSSProperties}
    >
      <div className={styles.fill} />
      {variant === 'pill' && icon && <span className={styles.icon}>{icon}</span>}
      {variant === 'thin' && <div className={styles.thumb} />}
    </div>
  );
}
