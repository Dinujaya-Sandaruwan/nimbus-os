/** Insert › Table: drag out how many rows and columns. */
import { useState } from 'react';

import { addElement, newTable } from '../../shared/store/ops';
import { useSlidesApi } from '../../shared/store/store';

import styles from './tables.module.css';

const COLS = 10;
const ROWS = 8;

export function TableGridPanel({ onDone }: { onDone: () => void }) {
  const store = useSlidesApi();
  const [over, setOver] = useState<[number, number]>([0, 0]);
  return (
    <div className={styles.gridPanel}>
      <div className={styles.gridTitle}>
        {over[0] ? `${over[1]} x ${over[0]} Table` : 'Insert Table'}
      </div>
      <div
        className={styles.grid}
        role="grid"
        aria-label="Table size"
        onMouseLeave={() => setOver([0, 0])}
      >
        {Array.from({ length: ROWS * COLS }, (_, index) => {
          const r = Math.floor(index / COLS) + 1;
          const c = (index % COLS) + 1;
          return (
            <button
              key={index}
              type="button"
              className={styles.gridCell}
              data-on={r <= over[0] && c <= over[1] ? true : undefined}
              aria-label={`${c} by ${r} table`}
              onMouseEnter={() => setOver([r, c])}
              onFocus={() => setOver([r, c])}
              onClick={() => {
                addElement(store, newTable(store, r, c), 'Insert Table');
                onDone();
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
