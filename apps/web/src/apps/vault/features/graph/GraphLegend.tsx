import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

import type { LegendEntry } from './colours';
import { loadKeyShut, saveKeyShut } from './settings';
import styles from './GraphView.module.css';

interface GraphLegendProps {
  entries: readonly LegendEntry[];
  /** What the filter box holds, so the entry it came from can show it's on. */
  filter: string;
  onFilter: (query: string) => void;
  /** It's been folded or opened, so what's clear of it has changed. */
  onFold: () => void;
}

/**
 * What each colour means. Choosing one shows only those notes; choosing it again, all of them.
 * It folds away for anyone who'd rather see the graph, and stays that way.
 */
export function GraphLegend({ entries, filter, onFilter, onFold }: GraphLegendProps) {
  const [shut, setShut] = useState(loadKeyShut);
  if (!entries.length) return null;
  const Chevron = shut ? ChevronUp : ChevronDown;
  return (
    <div className={styles.legend} data-over-graph>
      <button
        type="button"
        className={styles.legendHead}
        aria-expanded={!shut}
        onClick={() => {
          setShut(!shut);
          saveKeyShut(!shut);
          onFold();
        }}
      >
        Colours
        <Chevron size={12} aria-hidden />
      </button>
      {!shut && (
        <ul className={styles.legendRows} aria-label="Colours">
          {entries.map(({ color, label, query, title }) => (
            <li key={query}>
              <button
                type="button"
                className={styles.legendRow}
                aria-pressed={filter === query}
                title={title ?? label}
                onClick={() => onFilter(filter === query ? '' : query)}
              >
                <span className={styles.swatch} style={{ background: color }} />
                <span className={styles.legendName}>{label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
