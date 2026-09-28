import type { NumLevel } from '../../shared/model/types';

import { markerText } from './library';
import styles from './FormatDialog.module.css';

/** Three items of a list drawn with `level`, as the Define New dialogs preview it. */
export function FormatPreview({ level }: { level: NumLevel }) {
  const font = level.run?.font;
  return (
    <div className={styles.preview} aria-label="Preview of the list">
      <div className={styles.ghost} />
      <div className={styles.items}>
        {[1, 2, 3].map((n) => (
          <div key={n} className={styles.item}>
            <span
              className={styles.marker}
              data-align={level.align}
              style={{ fontFamily: font ? `"${font}", Calibri, Carlito` : undefined }}
            >
              {markerText(level, n)}
            </span>
            <span className={styles.lines}>
              <span className={styles.line} />
              <span className={styles.line} data-short />
            </span>
          </div>
        ))}
      </div>
      <div className={styles.ghost} />
    </div>
  );
}
