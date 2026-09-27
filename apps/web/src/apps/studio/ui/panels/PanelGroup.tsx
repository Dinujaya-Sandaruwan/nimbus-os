/**
 * A group of panels sharing one box, shown one at a time by tab. The
 * group folds down to its tabs.
 */
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import styles from './Panels.module.css';

export interface PanelTab {
  id: string;
  label: string;
  render: () => ReactNode;
}

interface Props {
  tabs: PanelTab[];
  /** Takes the dock's spare height. */
  grow?: boolean;
  /** Starts folded down to its tabs. */
  folded?: boolean;
}

export function PanelGroup({ tabs, grow = false, folded = false }: Props) {
  const [current, setCurrent] = useState(tabs[0]?.id);
  const [open, setOpen] = useState(!folded);
  const shown = tabs.find((tab) => tab.id === current) ?? tabs[0];
  return (
    <section
      className={styles.group}
      data-grow={(grow && open) || undefined}
      aria-label={shown?.label}
    >
      <div className={styles.tabs} role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={tab.id === shown?.id}
            onClick={() => {
              setCurrent(tab.id);
              setOpen(true);
            }}
          >
            {tab.label}
          </button>
        ))}
        <button
          type="button"
          className={styles.fold}
          aria-label={open ? 'Collapse' : 'Expand'}
          onClick={() => setOpen(!open)}
        >
          {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        </button>
      </div>
      {open && shown && (
        <div className={styles.body} role="tabpanel">
          {shown.render()}
        </div>
      )}
    </section>
  );
}
