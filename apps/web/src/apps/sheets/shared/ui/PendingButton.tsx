import type { ReactNode } from 'react';

import dialogStyles from '@/components/office/Dialog.module.css';

import styles from './PendingButton.module.css';
import { usePending } from './usePending';

/**
 * A dialog footer button for work that may take a while: from its click
 * until `onClick`'s promise settles it ignores further clicks, and after
 * a moment shows a spinner over its label, keeping its size.
 */
export function PendingButton({
  children,
  primary,
  disabled,
  onClick,
}: {
  children: ReactNode;
  primary?: boolean;
  disabled?: boolean;
  onClick: () => unknown;
}) {
  const { pending, showing, run } = usePending();
  return (
    <button
      type="button"
      className={`${dialogStyles.button ?? ''} ${styles.pending ?? ''}`}
      data-primary={primary || undefined}
      data-showing={showing || undefined}
      aria-busy={pending || undefined}
      disabled={disabled}
      onClick={() => run(onClick)}
    >
      <span className={styles.label}>{children}</span>
      {showing && <span className={styles.spinner} role="progressbar" aria-label="Working" />}
    </button>
  );
}
