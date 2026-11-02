import type { PaneGeometry } from '../../shared/grid/contracts';
import { cellRange } from '../../shared/model/address';
import { useSheets } from '../../shared/store/store';

import styles from './Notes.module.css';

/** The triangle's side, in pixels at 100%. */
const SIZE = 6;

/** The red triangle in the top-right corner of each cell with a note this pane shows. */
export function NoteMarks({ pane }: { pane: PaneGeometry }) {
  // The sheet object stays the same when its notes change; the revision says they may have.
  useSheets((state) => state.revision);
  const { sheet, rows, cols } = pane;
  if (!sheet.notes?.length) return null;
  const size = Math.max(4, SIZE * pane.scale);
  return (
    <>
      {sheet.notes
        .filter(
          ({ row, col }) =>
            row >= rows.first &&
            row <= rows.last &&
            col >= cols.first &&
            col <= cols.last &&
            !sheet.hiddenRows.has(row) &&
            !sheet.hiddenCols.has(col),
        )
        .map(({ row, col }) => {
          const rect = pane.rect(cellRange(row, col));
          return (
            <div
              key={`${String(row)},${String(col)}`}
              className={styles.mark}
              data-note-mark={`${String(row)},${String(col)}`}
              style={{
                left: rect.left + rect.width - size,
                top: rect.top,
                width: size,
                height: size,
              }}
            />
          );
        })}
    </>
  );
}
