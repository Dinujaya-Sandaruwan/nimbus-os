import { SquareArrowOutDownRight } from 'lucide-react';
import type { ReactNode } from 'react';

import styles from './Ribbon.module.css';

interface Props {
  label: string;
  /** The dialog launcher in the group's corner, e.g. "Font Settings". */
  launcher?: { label: string; onClick: () => void };
  children: ReactNode;
}

/** A labelled group of ribbon controls, as "Font" or "Clipboard" on Home. */
export function RibbonGroup({ label, launcher, children }: Props) {
  return (
    <section className={styles.group} aria-label={label}>
      <div className={styles.groupBody}>{children}</div>
      <div className={styles.groupLabel}>
        {label}
        {launcher && (
          <button
            type="button"
            className={styles.launcher}
            aria-label={launcher.label}
            title={launcher.label}
            onMouseDown={(event) => event.preventDefault()}
            onClick={launcher.onClick}
          >
            <SquareArrowOutDownRight size={10} />
          </button>
        )}
      </div>
    </section>
  );
}

/** Controls stacked in up to three rows, as small buttons sit on the ribbon. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className={styles.rows}>{children}</div>;
}

/** One row of controls; `joined` draws them as one bordered strip. */
export function Row({ children, joined }: { children: ReactNode; joined?: boolean }) {
  return (
    <div className={styles.row} data-joined={joined || undefined}>
      {children}
    </div>
  );
}
