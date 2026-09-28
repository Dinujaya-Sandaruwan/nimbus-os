import { X } from 'lucide-react';
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

import styles from './Dialog.module.css';

export interface DialogTab {
  id: string;
  label: string;
}

interface Props {
  title: string;
  children: ReactNode;
  onOk: () => void;
  onCancel: () => void;
  okLabel?: string;
  /** Tabs across the top, as the Font dialog's Font and Advanced. */
  tabs?: readonly DialogTab[];
  tab?: string;
  onTab?: (id: string) => void;
  /** Buttons at the left of the footer, e.g. Set As Default. */
  extra?: ReactNode;
  width?: number;
}

/**
 * The frame Writer's dialogs share. It sits over the window, takes the
 * keyboard (Enter is OK, Escape Cancel) and keeps keys from the document.
 */
export function Dialog({
  title,
  children,
  onOk,
  onCancel,
  okLabel = 'OK',
  tabs,
  tab,
  onTab,
  extra,
  width = 420,
}: Props) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const first =
      ref.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      ref.current?.querySelector<HTMLElement>('input, select, [tabindex="0"]');
    (first ?? ref.current)?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    const target = event.target as HTMLElement;
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (
      event.key === 'Enter' &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLButtonElement)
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
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        style={{ width }}
        onKeyDown={onKeyDown}
      >
        <div className={styles.titleBar}>
          <span id={`${id}-title`}>{title}</span>
          <button type="button" className={styles.close} aria-label="Close" onClick={onCancel}>
            <X size={14} />
          </button>
        </div>
        {tabs && (
          <div className={styles.tabs} role="tablist">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                className={styles.tab}
                aria-selected={item.id === tab}
                onClick={() => onTab?.(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        <div className={styles.body} role={tabs ? 'tabpanel' : undefined}>
          {children}
        </div>
        <div className={styles.footer}>
          <div className={styles.left}>{extra}</div>
          <button type="button" className={styles.button} data-primary onClick={onOk}>
            {okLabel}
          </button>
          <button type="button" className={styles.button} onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/** A footer button beside OK and Cancel, for `extra`. */
export function DialogButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={styles.button} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
