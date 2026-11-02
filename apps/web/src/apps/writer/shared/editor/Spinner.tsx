import type { ReactNode } from 'react';

import styles from './Spinner.module.css';

/** A turning ring, held back a moment so a quick answer doesn't flash it. */
export function Spinner({ size = 14 }: { size?: number }) {
  return (
    <span className={styles.spinner} style={{ width: size, height: size }} aria-hidden="true" />
  );
}

/** A button's icon, giving way to a spinner of its size while its work goes on. */
export function BusyIcon({
  busy,
  size,
  children,
}: {
  busy: boolean;
  size: number;
  children: ReactNode;
}) {
  if (!busy) return children;
  return (
    <span className={styles.swap} style={{ width: size, height: size }}>
      <span className={styles.leaving}>{children}</span>
      <Spinner size={size} />
    </span>
  );
}
