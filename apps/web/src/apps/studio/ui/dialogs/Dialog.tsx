/**
 * The frame every Studio dialog shares: a sheet over the workspace with a
 * title, the settings, an optional Preview switch and OK/Cancel. Enter
 * confirms and Escape cancels; keys don't reach the canvas behind it.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  children: ReactNode;
  onOk: () => void;
  onCancel: () => void;
  okLabel?: string;
  okDisabled?: boolean;
  /** Shows the Preview checkbox when set. */
  preview?: { on: boolean; toggle: (on: boolean) => void };
  /** Extra buttons on the left of the footer, e.g. Auto or Reset. */
  extra?: ReactNode;
  width?: number;
}

export function Dialog({
  title,
  children,
  onOk,
  onCancel,
  okLabel = 'OK',
  okDisabled = false,
  preview,
  extra,
  width = 380,
}: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Focus the first control, so keys go to the dialog and not the canvas.
    const first = ref.current?.querySelector<HTMLElement>('input, select, button, [tabindex="0"]');
    (first ?? ref.current)?.focus({ preventScroll: true });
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
      !okDisabled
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
          <div className={styles.left}>
            {preview && (
              <label className={styles.preview}>
                <input
                  type="checkbox"
                  checked={preview.on}
                  onChange={(event) => preview.toggle(event.target.checked)}
                />
                Preview
              </label>
            )}
            {extra}
          </div>
          <button type="button" className={styles.button} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.button}
            data-primary
            disabled={okDisabled}
            onClick={onOk}
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** A secondary footer button, for `extra`. */
export function DialogButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className={styles.button} onClick={onClick}>
      {children}
    </button>
  );
}
