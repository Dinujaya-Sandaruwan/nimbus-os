import { ChevronDown, ChevronRight } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

import styles from './FormatChartPane.module.css';

/** A Format pane section that opens and closes on its heading, as Excel's do. */
export function PaneSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className={styles.section}>
      <button
        type="button"
        className={styles.sectionHead}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        {title}
      </button>
      {open && (
        <div id={id} className={styles.sectionBody} role="group" aria-label={title}>
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * A bound or unit Excel works out unless one is typed: blank is Auto, and
 * a typed value shows Reset to go back to it.
 */
export function AutoNumber({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const number = Number.parseFloat(text);
    setText(null);
    onChange(text.trim() === '' || !Number.isFinite(number) ? undefined : number);
  };
  return (
    <div className={styles.autoRow}>
      <label htmlFor={id} className={styles.autoLabel}>
        {label}
      </label>
      <input
        id={id}
        className={styles.autoInput}
        value={text ?? (value === undefined ? '' : String(value))}
        placeholder="Auto"
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit();
        }}
      />
      <button
        type="button"
        className={styles.autoButton}
        disabled={value === undefined}
        onClick={() => onChange(undefined)}
      >
        {value === undefined ? 'Auto' : 'Reset'}
      </button>
    </div>
  );
}
