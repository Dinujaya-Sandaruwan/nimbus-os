import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import styles from './Ribbon.module.css';
import { spinStep } from './spin';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A check box on the ribbon, as Header & Footer's "Different First Page".
 * A button, so ticking it with the mouse leaves the cursor where it was.
 */
export function RibbonCheck({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      className={styles.check}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onChange(!checked)}
    >
      <span className={styles.checkBox}>{checked && <Check size={11} strokeWidth={3} />}</span>
      {label}
    </button>
  );
}

/**
 * A spin box on the ribbon, with an icon before it, as Header & Footer's
 * "Header from Top". What's typed takes effect when it reads as a number.
 */
export function RibbonSpin({
  label,
  icon,
  value,
  format,
  parse,
  step,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  icon?: ReactNode;
  value: number;
  format: (value: number) => string;
  parse: (text: string) => number | null;
  step: number;
  min: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const spin = (direction: 1 | -1) => {
    setText(null);
    onChange(clamp(spinStep(value, step, direction), min, max));
  };

  return (
    <div className={styles.spinRow} title={label} style={disabled ? { opacity: 0.5 } : undefined}>
      {icon && <span className={styles.spinIcon}>{icon}</span>}
      <label htmlFor={id} className={styles.spinLabel}>
        {label}
      </label>
      <div className={styles.combo}>
        <input
          id={id}
          className={styles.comboInput}
          disabled={disabled}
          value={text ?? format(value)}
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            const parsed = parse(event.target.value);
            if (parsed !== null) onChange(clamp(parsed, min, max));
          }}
          onFocus={(event) => event.target.select()}
          onBlur={() => setText(null)}
          onKeyDown={(event) => {
            const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
            if (!direction) return;
            event.preventDefault();
            spin(direction);
          }}
        />
        <div className={styles.spinButtons}>
          {([1, -1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              tabIndex={-1}
              disabled={disabled}
              aria-label={`${direction > 0 ? 'Increase' : 'Decrease'} ${label}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => spin(direction)}
            >
              {direction > 0 ? <ChevronUp size={8} /> : <ChevronDown size={8} />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
