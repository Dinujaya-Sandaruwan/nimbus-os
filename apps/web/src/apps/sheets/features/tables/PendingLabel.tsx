import type { ReactNode } from 'react';

import styles from './PendingLabel.module.css';

/**
 * A control's label that gives way to a spinner while its work runs,
 * keeping the control's size.
 */
export function PendingLabel({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <span className={styles.label}>
      <span className={styles.text} data-hidden={pending || undefined}>
        {children}
      </span>
      {pending && <span className={styles.spinner} role="status" aria-label="Working" />}
    </span>
  );
}
