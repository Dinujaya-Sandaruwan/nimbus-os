/**
 * The frame every Montage dialog shares: a sheet over the workspace with a
 * title, the settings and OK/Cancel. Enter confirms and Escape cancels;
 * keys don't reach the panels behind it.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react';

import styles from './Dialog.module.css';
import { NumberInput } from './NumberInput';

interface DialogProps {
  title: string;
  children: ReactNode;
  onOk: () => void;
  onCancel: () => void;
  okLabel?: string;
  okDisabled?: boolean;
  /** The OK action is running: a spinner on the button, and no second click. */
  pending?: boolean;
  /** For a dialog that only shows something, with one button to close it. */
  noCancel?: boolean;
  width?: number;
}

export function Dialog({
  title,
  children,
  onOk,
  onCancel,
  okLabel = 'OK',
  okDisabled = false,
  pending = false,
  noCancel = false,
  width = 400,
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    // Looked up now: once the dialog is gone it has no parents to search.
    const home = ref.current?.parentElement?.closest<HTMLElement>('[tabindex]');
    // Focus the first control, so keys go to the dialog and not the panels.
    const first = ref.current?.querySelector<HTMLElement>('input, select, button');
    (first ?? ref.current)?.focus({ preventScroll: true });
    if (first instanceof HTMLInputElement) first.select();
    return () => {
      // Give the focus back, or shortcuts stop working until the next click.
      const stillThere =
        previous instanceof HTMLElement && previous.isConnected && previous !== document.body;
      const back = stillThere && (!home || home.contains(previous)) ? previous : home;
      back?.focus({ preventScroll: true });
    };
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (
      event.key === 'Enter' &&
      !(event.target instanceof HTMLTextAreaElement) &&
      !(event.target instanceof HTMLButtonElement) &&
      !okDisabled &&
      !pending
    ) {
      event.preventDefault();
      onOk();
    }
  };

  return (
    <div className={styles.backdrop} onPointerDown={(event) => event.stopPropagation()}>
      <div
        ref={ref}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{ width }}
        onKeyDown={onKeyDown}
      >
        <div className={styles.title}>{title}</div>
        <div className={styles.body}>{children}</div>
        <div className={styles.footer}>
          {!noCancel && (
            <button type="button" className={styles.button} onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className={styles.button}
            data-primary
            data-pending={pending || undefined}
            aria-busy={pending || undefined}
            disabled={okDisabled || pending}
            onClick={onOk}
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A heading over a group of fields. */
export function DialogSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className={styles.section}>
      <legend className={styles.legend}>{title}</legend>
      {children}
    </fieldset>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Shown after the box, e.g. "seconds". */
  unit?: string;
}

/** A labelled number box. Only finite numbers reach `onChange`. */
export function NumberField({ label, value, onChange, min, max, step, unit }: NumberFieldProps) {
  const id = useId();
  return (
    <div className={styles.row}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <NumberInput
        id={id}
        className={styles.input}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={onChange}
      />
      {unit && <span className={styles.unit}>{unit}</span>}
    </div>
  );
}

/** A labelled line of text, such as a name. */
export function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className={styles.row}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        className={styles.select}
        value={value}
        spellCheck={false}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}
