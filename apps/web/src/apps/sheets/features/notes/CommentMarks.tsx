import type { PaneGeometry } from '../../shared/grid/contracts';
import { cellRange } from '../../shared/model/address';
import { useSheets } from '../../shared/store/store';

import styles from './Comments.module.css';

/** The mark's side, in pixels at 100%. */
const SIZE = 7;

/** The purple corner of each cell with a comment thread this pane shows, grey once resolved. */
export function CommentMarks({ pane }: { pane: PaneGeometry }) {
  // The sheet object stays the same when its threads change; the revision says they may have.
  useSheets((state) => state.revision);
  const { sheet, rows, cols } = pane;
  if (!sheet.comments?.length) return null;
  const size = Math.max(5, SIZE * pane.scale);
  return (
    <>
      {sheet.comments
        .filter(
          ({ row, col }) =>
            row >= rows.first &&
            row <= rows.last &&
            col >= cols.first &&
            col <= cols.last &&
            !sheet.hiddenRows.has(row) &&
            !sheet.hiddenCols.has(col),
        )
        .map(({ row, col, resolved }) => {
          const rect = pane.rect(cellRange(row, col));
          const key = `${String(row)},${String(col)}`;
          return (
            <div
              key={key}
              className={`${styles.mark} ${resolved ? styles.markResolved : ''}`}
              data-comment-mark={key}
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
