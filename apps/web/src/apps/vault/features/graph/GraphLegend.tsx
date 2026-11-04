import type { LegendEntry } from './colours';
import styles from './GraphView.module.css';

interface GraphLegendProps {
  entries: readonly LegendEntry[];
  /** What the filter box holds, so the entry it came from can show it's on. */
  filter: string;
  onFilter: (query: string) => void;
}

/** What each colour means. Choosing one shows only those notes; choosing it again, all of them. */
export function GraphLegend({ entries, filter, onFilter }: GraphLegendProps) {
  if (!entries.length) return null;
  return (
    <ul className={styles.legend} aria-label="Colours" data-over-graph>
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
  );
}
