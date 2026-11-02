import { useWriter } from '../shared/editor/store';

import styles from './Workspace.module.css';

/** A running line across the top of the window while a file is saved or opened. */
export function BusyBar() {
  const busy = useWriter((state) => state.busy);
  if (!busy) return null;
  return (
    <div className={styles.busyBar} role="status" aria-label={busy}>
      <span />
    </div>
  );
}
