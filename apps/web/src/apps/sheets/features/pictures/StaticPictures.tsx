import type { SheetAxes } from '../../shared/layout/axes';
import { columnLeft, rowTop } from '../../shared/model/anchor';
import type { IndexSpan } from '../../shared/model/pageSetup';
import type { Sheet } from '../../shared/model/sheet';
import styles from './PictureLayer.module.css';
import { pictureUrl } from './pictureUrl';

/** A sheet's pictures over a block of its cells, at full size with nothing to click, for printing. */
export function StaticPictures({
  sheet,
  axes,
  rows,
  cols,
}: {
  sheet: Sheet;
  /** The sheet's axes at 100%. */
  axes: SheetAxes;
  rows: IndexSpan;
  cols: IndexSpan;
}) {
  const baseX = axes.cols.offset(cols.first);
  const baseY = axes.rows.offset(rows.first);
  const blockWidth = axes.cols.offset(cols.last + 1) - baseX;
  const blockHeight = axes.rows.offset(rows.last + 1) - baseY;
  return (sheet.pictures ?? []).map((picture) => {
    const { from, to } = picture.anchor;
    const left = columnLeft(sheet, from.col) + from.colOffset - baseX;
    const top = rowTop(sheet, from.row) + from.rowOffset - baseY;
    const width = columnLeft(sheet, to.col) + to.colOffset - baseX - left;
    const height = rowTop(sheet, to.row) + to.rowOffset - baseY - top;
    if (width <= 0 || height <= 0) return null;
    if (left >= blockWidth || top >= blockHeight || left + width <= 0 || top + height <= 0)
      return null;
    return (
      <img
        key={picture.id}
        className={styles.printed}
        style={{ left, top, width, height }}
        src={pictureUrl(picture)}
        alt={picture.description ?? picture.name}
      />
    );
  });
}
