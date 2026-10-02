import type { MouseEvent } from 'react';

import styles from './DataTools.module.css';

/** The wizard's step 1 preview: the selected cells' text, numbered, as it reads. */
export function LinesPreview({ lines, label }: { lines: readonly string[]; label: string }) {
  return (
    <div className={styles.preview} role="region" aria-label={label} tabIndex={0}>
      <pre className={styles.lines}>
        {lines.map((line, i) => `${String(i + 1).padStart(2)} ${line}`).join('\n')}
      </pre>
    </div>
  );
}

/**
 * Steps 2 and 3's Data preview: the lines cut into fields as the settings
 * so far would cut them. Given `headers`, each column has a heading that
 * selects it, as step 3's do for setting its format; Shift adds the
 * columns between to the selection, Ctrl or Cmd adds one.
 */
export function DataPreview({
  rows,
  label = 'Data preview',
  headers,
  selected,
  skipped,
  headerRow,
  onSelect,
}: {
  rows: readonly (readonly string[])[];
  label?: string;
  headers?: readonly string[];
  selected?: ReadonlySet<number>;
  skipped?: ReadonlySet<number>;
  /** "My data has headers": the first line reads as headings. */
  headerRow?: boolean;
  onSelect?: (column: number, how: 'only' | 'add' | 'extend') => void;
}) {
  const width = rows[0]?.length ?? 0;
  const columns = Array.from({ length: Math.max(width, headers?.length ?? 0) }, (_, i) => i);
  const pick = (column: number) => (event: MouseEvent) =>
    onSelect?.(column, event.shiftKey ? 'extend' : event.ctrlKey || event.metaKey ? 'add' : 'only');
  const marks = (column: number) => ({
    'data-selected': selected?.has(column) || undefined,
    'data-skip': skipped?.has(column) || undefined,
  });
  return (
    <div className={styles.preview} role="region" aria-label={label} tabIndex={0}>
      <table className={styles.grid}>
        {headers && (
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column}
                  scope="col"
                  aria-selected={selected?.has(column) ?? false}
                  onClick={pick(column)}
                  {...marks(column)}
                >
                  {headers[column] ?? ''}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map((fields, row) => (
            <tr key={row} className={headerRow && row === 0 ? styles.headerRow : undefined}>
              {columns.map((column) => (
                <td key={column} onClick={headers ? pick(column) : undefined} {...marks(column)}>
                  {fields[column] ?? ''}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
