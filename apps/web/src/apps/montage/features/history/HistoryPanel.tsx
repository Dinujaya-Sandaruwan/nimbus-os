/**
 * The History panel: every step since the project opened. Clicking one
 * goes back (or forward) to it; the steps after it stay until the next
 * edit replaces them.
 */
import { Clapperboard } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { useMontage } from '../../shared/store/store';
import styles from './History.module.css';

export function HistoryPanel() {
  const entries = useMontage((s) => s.history.entries);
  const index = useMontage((s) => s.history.index);
  const name = useMontage((s) => s.name);
  const jump = useMontage((s) => s.jumpToHistory);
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
          key={`${String(i)}-${entry.label}`}
          type="button"
          className={styles.row}
          aria-current={i === index ? 'step' : undefined}
          data-undone={i > index || undefined}
          onClick={() => {
            jump(i);
          }}
        >
          {i === 0 && <Clapperboard size={13} className={styles.icon} />}
          {i === 0 ? `${name} (${entry.label})` : entry.label}
        </button>
      ))}
    </div>
  );
}
