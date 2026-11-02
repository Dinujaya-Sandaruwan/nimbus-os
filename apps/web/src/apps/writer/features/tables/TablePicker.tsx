import { Table, TableProperties } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

import styles from './TablePicker.module.css';

/** The size of the grid Insert ▸ Table drops down: ten columns by eight rows. */
export const GRID_COLUMNS = 10;
export const GRID_ROWS = 8;

interface Size {
  rows: number;
  columns: number;
}

const MOVES: Record<string, [rows: number, columns: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/**
 * Insert ▸ Table's dropdown: a grid to sweep out a table's size, named
 * above it as Word does ("3x2 Table"), Insert Table… for the rest, and
 * Convert Text to Table… while text is selected.
 */
export function TablePicker({
  onInsert,
  onDialog,
  canConvert,
  onConvert,
}: {
  onInsert: (rows: number, columns: number) => void;
  onDialog: () => void;
  canConvert: boolean;
  onConvert: () => void;
}) {
  const [size, setSize] = useState<Size | null>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = MOVES[event.key];
    if (!move) return;
    event.preventDefault();
    const rows = Math.min(GRID_ROWS, Math.max(1, (size?.rows ?? 0) + move[0]));
    const columns = Math.min(GRID_COLUMNS, Math.max(1, (size?.columns ?? 0) + move[1]));
    event.currentTarget
      .querySelector<HTMLButtonElement>(`[data-row="${rows}"][data-column="${columns}"]`)
      ?.focus();
  };

  return (
    <div className={styles.picker}>
      <div className={styles.title} aria-live="polite">
        {size ? `${size.columns}x${size.rows} Table` : 'Insert Table'}
      </div>
      <div
        className={styles.grid}
        role="group"
        aria-label="Table size"
        onKeyDown={onKeyDown}
        onMouseLeave={() => setSize(null)}
      >
        {Array.from({ length: GRID_ROWS * GRID_COLUMNS }, (_, at) => {
          const rows = Math.floor(at / GRID_COLUMNS) + 1;
          const columns = (at % GRID_COLUMNS) + 1;
          const on = !!size && rows <= size.rows && columns <= size.columns;
          return (
            <button
              key={at}
              type="button"
              className={styles.cell}
              aria-label={`${columns}x${rows} Table`}
              tabIndex={at ? -1 : 0}
              data-row={rows}
              data-column={columns}
              data-on={on || undefined}
              onMouseEnter={() => setSize({ rows, columns })}
              onFocus={() => setSize({ rows, columns })}
              onClick={() => onInsert(rows, columns)}
            />
          );
        })}
      </div>
      <div className={styles.separator} />
      <button type="button" className={styles.row} onClick={onDialog}>
        <Table size={14} />
        Insert Table…
      </button>
      <button type="button" className={styles.row} disabled={!canConvert} onClick={onConvert}>
        <TableProperties size={14} />
        Convert Text to Table…
      </button>
    </div>
  );
}
