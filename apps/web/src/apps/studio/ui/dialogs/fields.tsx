/**
 * Form rows for the dialogs: a number with a slider, a choice, a text, a
 * checkbox and a colour well.
 */
import { useState, type ReactNode } from 'react';

import { Slider } from '@/components/controls/Slider';

import { parseHex, toHex, type RGB } from '../../engine/color';
import styles from './fields.module.css';

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Hides the slider, for sizes where only typing makes sense. */
  noSlider?: boolean;
  disabled?: boolean;
}

const decimals = (step: number): number =>
  step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  noSlider = false,
  disabled = false,
}: NumberFieldProps) {
  const shown = value.toFixed(decimals(step));
  // What's being typed; null shows the value itself.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? shown;
  const clampTo = (v: number) => Math.min(max, Math.max(min, v));
  const commitText = () => {
    const parsed = Number(text);
    if (draft !== null && text.trim() !== '' && Number.isFinite(parsed)) onChange(clampTo(parsed));
    setDraft(null);
  };
  return (
    <div className={styles.row}>
      <div className={styles.header}>
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>
          <input
            className={styles.number}
            aria-label={label}
            inputMode="decimal"
            disabled={disabled}
            value={text}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commitText}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitText();
              if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault();
                const delta = (event.key === 'ArrowUp' ? step : -step) * (event.shiftKey ? 10 : 1);
                onChange(clampTo(Number((value + delta).toFixed(decimals(step)))));
              }
            }}
          />
          {unit && <span className={styles.unit}>{unit}</span>}
        </span>
      </div>
      {!noSlider && (
        <Slider
          label={label}
          value={value}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={onChange}
        />
      )}
    </div>
  );
}

export function ChoiceField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className={styles.inline}>
      <span className={styles.label}>{label}</span>
      <select
        className={styles.select}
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

export function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={styles.inline}>
      <span className={styles.label}>{label}</span>
      <input
        className={styles.text}
        aria-label={label}
        value={value}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

export function CheckField({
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

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: RGB;
  onChange: (value: RGB) => void;
}) {
  return (
    <label className={styles.inline}>
      <span className={styles.label}>{label}</span>
      <input
        type="color"
        className={styles.color}
        value={toHex(value)}
        onChange={(event) => {
          const rgb = parseHex(event.target.value);
          if (rgb) onChange(rgb);
        }}
      />
    </label>
  );
}

/** A titled group of rows. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <fieldset className={styles.section}>
      {title && <legend className={styles.legend}>{title}</legend>}
      {children}
    </fieldset>
  );
}

/** Two or more fields side by side. */
export function Columns({ children }: { children: ReactNode }) {
  return <div className={styles.columns}>{children}</div>;
}
