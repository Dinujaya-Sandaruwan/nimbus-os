import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';

import styles from './BusyIcon.module.css';

/** A ribbon button's icon that turns into a spinner, after a moment, while the button's work runs. */
export function BusyIcon({ busy, children }: { busy: boolean; children: ReactNode }) {
  if (!busy) return children;
  return (
    <span className={styles.busy} role="status" aria-label="Working">
      <span className={styles.idle}>{children}</span>
      <LoaderCircle className={styles.spinner} size={22} />
    </span>
  );
}
