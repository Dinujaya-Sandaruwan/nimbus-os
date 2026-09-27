/**
 * The History panel: every step since the document opened. Clicking one
 * goes back (or forward) to it; the steps after it stay until the next
 * edit replaces them.
 */
import { FileImage } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { useStudio } from '../../state/store';
import styles from './History.module.css';

export function HistoryPanel() {
  const entries = useStudio((s) => s.history.entries);
  const index = useStudio((s) => s.history.index);
  const name = useStudio((s) => s.name);
  const jump = useStudio((s) => s.jump);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const current = list.current?.querySelector<HTMLElement>('[aria-current="step"]');
    current?.scrollIntoView({ block: 'nearest' });
  }, [index, entries.length]);

  return (
    <div className={styles.history} ref={list} role="group" aria-label="History">
      {entries.map((entry, i) => (
        <button
          // Entries are only added and trimmed, so position plus label is stable enough.
          key={`${i}-${entry.label}`}
          type="button"
          className={styles.historyRow}
          aria-current={i === index ? 'step' : undefined}
          data-undone={i > index || undefined}
          onClick={() => jump(i)}
        >
          {i === 0 && <FileImage size={13} className={styles.historyIcon} />}
          {i === 0 ? `${name} (${entry.label})` : entry.label}
        </button>
      ))}
    </div>
  );
}
