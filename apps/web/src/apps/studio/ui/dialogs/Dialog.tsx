/**
 * The frame every Studio dialog shares: a sheet over the workspace with a
 * title, the settings, an optional Preview switch and OK/Cancel. Enter
 * confirms and Escape cancels; keys don't reach the canvas behind it.
 */
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { afterPaint, isLarge } from '../../commands/busy';
import { StudioContext } from '../../state/store';
import { Spinner } from '../Spinner';
import styles from './Dialog.module.css';

interface DialogProps {
  title: string;
  children: ReactNode;
  /** May be async, or heavy on a big canvas: OK shows it's working meanwhile. */
  onOk: () => unknown;
  onCancel: () => void;
  okLabel?: string;
  okDisabled?: boolean;
  /** Shows the Preview checkbox when set. */
  preview?: { on: boolean; toggle: (on: boolean) => void; working?: boolean };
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
  const store = useContext(StudioContext);
  const [pending, setPending] = useState(false);
  const running = useRef(false);

  const confirm = async (): Promise<void> => {
    if (running.current || okDisabled) return;
    running.current = true;
    const large = store ? isLarge(store.getState().doc) : false;
    if (large) setPending(true);
    try {
      if (large) await afterPaint();
      const result = onOk();
      if (result instanceof Promise) {
        setPending(true);
        await result;
      }
    } finally {
      running.current = false;
      setPending(false);
    }
  };

  useEffect(() => {
    // Focus the first control, so keys go to the dialog and not the canvas.
    const first = ref.current?.querySelector<HTMLElement>('input, select, button, [tabindex="0"]');
    (first ?? ref.current)?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!pending) onCancel();
    } else if (
      event.key === 'Enter' &&
      !(event.target instanceof HTMLTextAreaElement) &&
      !(event.target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      void confirm();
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
                <span className={styles.previewSpin}>{preview.working && <Spinner />}</span>
              </label>
            )}
            {extra}
          </div>
          <button type="button" className={styles.button} disabled={pending} onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={styles.button}
            data-primary
            disabled={okDisabled}
            aria-busy={pending}
            onClick={() => void confirm()}
          >
            <span className={styles.okLabel} data-pending={pending || undefined}>
              {okLabel}
            </span>
            {pending && (
              <span className={styles.okSpinner}>
                <Spinner />
              </span>
            )}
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
