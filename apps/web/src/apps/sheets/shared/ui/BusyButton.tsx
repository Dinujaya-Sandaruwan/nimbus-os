import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';

import dialog from '@/components/office/Dialog.module.css';

import styles from './BusyButton.module.css';

/**
 * A dialog button that shows a spinner in place of its label while its work
 * runs (after 150 ms, so quick work doesn't flash), keeping its size.
 */
export function BusyButton({
  children,
  busy,
  primary,
  disabled,
  onClick,
}: {
  children: ReactNode;
  busy: boolean;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`${dialog.button} ${styles.button}`}
      data-primary={primary || undefined}
      disabled={disabled}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!busy) onClick();
      }}
    >
      <span className={styles.label} data-busy={busy || undefined}>
        {children}
      </span>
      {busy && (
        <span className={styles.spinner} aria-hidden>
          <LoaderCircle size={14} />
        </span>
      )}
    </button>
  );
}
