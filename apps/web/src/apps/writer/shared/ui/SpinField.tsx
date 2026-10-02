import { ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';

import { spinStep } from '@/components/office/spin';

import styles from './Dialog.module.css';
import { Field } from './DialogFields';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Word's spin box: a number typed with its unit, or stepped with the arrows
 * beside it or the up and down keys. What is typed takes effect as soon as
 * it reads as a number, and shows in the field's own format on leaving it.
 */
export function SpinField({
  label,
  value,
  format,
  parse,
  step,
  min,
  max,
  disabled,
  readOnly,
  onChange,
}: {
  label: string;
  /** Undefined shows blank, for a mixed selection. */
  value: number | undefined;
  format: (value: number) => string;
  /** The value typed text means, or null when it means none. */
  parse: (text: string) => number | null;
  step: number;
  min: number;
  max: number;
  disabled?: boolean;
  /** Greyed like a disabled field, but still showing its value. */
  readOnly?: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  // What is typed, while it is being typed; null shows the value.
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? (value === undefined || disabled ? '' : format(value));
  const off = disabled || readOnly;

  const spin = (direction: 1 | -1) => {
    setText(null);
    onChange(clamp(spinStep(value ?? min, step, direction), min, max));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
    if (!direction) return;
    event.preventDefault();
    spin(direction);
  };

  return (
    <Field label={label} htmlFor={id}>
      <div className={styles.spin} data-disabled={off || undefined}>
        <input
          id={id}
          className={styles.input}
          value={shown}
          disabled={off}
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            const parsed = parse(event.target.value);
            if (parsed !== null) onChange(clamp(parsed, min, max));
          }}
          onFocus={(event) => event.target.select()}
          onBlur={() => setText(null)}
          onKeyDown={onKeyDown}
        />
        <div className={styles.spinButtons}>
          {([1, -1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              tabIndex={-1}
              aria-label={`${direction > 0 ? 'Increase' : 'Decrease'} ${label.replace(/:$/, '')}`}
              disabled={off}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => spin(direction)}
            >
              {direction > 0 ? <ChevronUp size={9} /> : <ChevronDown size={9} />}
            </button>
          ))}
        </div>
      </div>
    </Field>
  );
}
