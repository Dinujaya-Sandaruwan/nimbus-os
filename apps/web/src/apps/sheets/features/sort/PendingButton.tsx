import type { ReactNode } from 'react';

import dialog from '@/components/office/Dialog.module.css';

import styles from './PendingButton.module.css';

/**
 * A dialog footer button for work that may take a while: it keeps its size,
 * shows a spinner over its label once `spinning`, and is busy (ignoring
 * clicks) while `pending`.
 */
export function PendingButton({
  children,
  primary,
  disabled,
  pending,
  spinning,
  onClick,
}: {
  children: ReactNode;
  primary?: boolean;
  disabled?: boolean;
  pending: boolean;
  spinning: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`${dialog.button} ${styles.button}`}
      data-primary={primary || undefined}
      data-spinning={spinning || undefined}
      disabled={disabled}
      aria-busy={pending || undefined}
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) onClick();
      }}
    >
      <span className={styles.label}>{children}</span>
      {spinning && <span className={styles.spinner} aria-hidden="true" />}
    </button>
  );
}
