/**
 * Compact controls for the options bar: a number whose label scrubs it,
 * a choice, a checkbox, and a row of toggle buttons.
 */
import { useRef, useState, type ReactNode } from 'react';

import styles from './OptionsBar.module.css';

interface NumberProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Shows and edits a 0–1 value as 0–100. */
  percent?: boolean;
  disabled?: boolean;
}

const decimals = (step: number): number =>
  step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));

/** Pixels of drag per step when scrubbing the label. */
const SCRUB_PX = 2;

export function OptionNumber({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  percent = false,
  disabled = false,
}: NumberProps) {
  const scale = percent ? 100 : 1;
  const lo = min * scale;
  const hi = max * scale;
  const shown = value * scale;
  const [draft, setDraft] = useState<string | null>(null);
  const scrub = useRef<{ x: number; from: number } | null>(null);
  const clampTo = (v: number) => Math.min(hi, Math.max(lo, v));
  const set = (v: number) => {
    const next = Number(clampTo(v).toFixed(decimals(step))) / scale;
    if (next !== value) onChange(next);
  };
  const commitText = () => {
    const parsed = Number(draft);
    if (draft !== null && draft.trim() !== '' && Number.isFinite(parsed)) set(parsed);
    setDraft(null);
  };
  return (
    <span className={styles.number} data-disabled={disabled || undefined}>
      <span
        className={styles.scrub}
        title={`Drag to change ${label.toLowerCase()}`}
        onPointerDown={(event) => {
          if (disabled || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          scrub.current = { x: event.clientX, from: shown };
        }}
        onPointerMove={(event) => {
          const start = scrub.current;
          if (!start) return;
          const steps = Math.round((event.clientX - start.x) / SCRUB_PX);
          set(start.from + steps * step * (event.shiftKey ? 10 : 1));
        }}
        onPointerUp={() => {
          scrub.current = null;
        }}
      >
        {label}:
      </span>
      <input
        className={styles.numberInput}
        aria-label={label}
        inputMode="decimal"
        disabled={disabled}
        value={draft ?? shown.toFixed(decimals(step))}
        onChange={(event) => setDraft(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={commitText}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            setDraft(null);
            event.currentTarget.blur();
          }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            const delta = (event.key === 'ArrowUp' ? step : -step) * (event.shiftKey ? 10 : 1);
            setDraft(null);
            set(shown + delta);
          }
        }}
      />
      {(unit ?? (percent ? '%' : undefined)) && <span className={styles.unit}>{unit ?? '%'}</span>}
    </span>
  );
}

export function OptionSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  /** Keeps the label for assistive tech only. */
  hideLabel?: boolean;
}) {
  return (
    <label className={styles.select}>
      {!hideLabel && <span className={styles.label}>{label}:</span>}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function OptionCheck({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

export interface Segment<T extends string> {
  value: T;
  label: string;
  icon: ReactNode;
}

/** Toggle buttons where one is on, like the selection modes. */
export function OptionSegments<T extends string>({
  label,
  value,
  segments,
  onChange,
}: {
  label: string;
  value: T;
  segments: readonly Segment<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <span className={styles.segments} role="group" aria-label={label}>
      {segments.map((segment) => (
        <button
          key={segment.value}
          type="button"
          className={styles.segment}
          aria-label={segment.label}
          title={segment.label}
          aria-pressed={segment.value === value}
          onClick={() => onChange(segment.value)}
        >
          {segment.icon}
        </button>
      ))}
    </span>
  );
}

/** A thin rule between groups of options. */
export function OptionDivider() {
  return <span className={styles.divider} aria-hidden />;
}
