import type { CellDecorator } from '../../shared/grid/contracts';
import type { SheetAxes } from '../../shared/layout/axes';
import type { DateSystem } from '../../shared/format/dates';
import type { IndexSpan } from '../../shared/model/pageSetup';
import type { Sheet } from '../../shared/model/sheet';
import type { StyleTable } from '../../shared/model/styles';

import { MergeLayer } from './MergeLayer';
import { Row } from './Row';
import styles from './Grid.module.css';

export interface StaticCellsProps {
  sheet: Sheet;
  styles: StyleTable;
  /** The sheet's axes at 100%: see `fullSizeAxes`. */
  axes: SheetAxes;
  rows: IndexSpan;
  cols: IndexSpan;
  dateSystem: DateSystem;
  decorators: readonly CellDecorator[];
  gridlines: boolean;
}

/**
 * A block of cells at full size with nothing to click, for printing. It
 * draws what the grid draws, from the same parts, so a page looks like the
 * sheet: fonts, fills, borders, merges, conditional formats and tables.
 */
export function StaticCells(props: StaticCellsProps) {
  const { sheet, axes, rows, cols, gridlines } = props;
  const baseX = axes.cols.offset(cols.first);
  const baseY = axes.rows.offset(rows.first);
  const width = axes.cols.offset(cols.last + 1) - baseX;
  const height = axes.rows.offset(rows.last + 1) - baseY;

  const drawn = [];
  for (let row = rows.first; row <= rows.last; row++) {
    if (axes.rows.size(row) <= 0) continue;
    drawn.push(
      <Row
        key={row}
        sheet={sheet}
        styles={props.styles}
        axes={axes}
        row={row}
        top={axes.rows.offset(row) - baseY}
        scale={1}
        colFrom={cols.first}
        colTo={cols.last}
        baseX={baseX}
        dateSystem={props.dateSystem}
        decorators={props.decorators}
        revision={0}
        fonts={0}
      />,
    );
  }

  const lines = [];
  if (gridlines) {
    for (let col = cols.first; col <= cols.last; col++)
      if (axes.cols.size(col) > 0)
        lines.push(
          <div
            key={`c${String(col)}`}
            className={styles.vline}
            style={{ left: axes.cols.end(col) - 1 - baseX, height }}
          />,
        );
    for (let row = rows.first; row <= rows.last; row++)
      if (axes.rows.size(row) > 0)
        lines.push(
          <div
            key={`r${String(row)}`}
            className={styles.hline}
            style={{ top: axes.rows.end(row) - 1 - baseY, width }}
          />,
        );
  }

  return (
    <div className={styles.staticCells} style={{ width, height }} data-gridlines={gridlines || undefined}>
      {lines}
      {drawn}
      {sheet.merges.length > 0 && (
        <MergeLayer
          sheet={sheet}
          styles={props.styles}
          axes={axes}
          scale={1}
          area={{ top: rows.first, bottom: rows.last, left: cols.first, right: cols.last }}
          baseX={baseX}
          baseY={baseY}
          dateSystem={props.dateSystem}
          decorators={props.decorators}
          revision={0}
          fonts={0}
        />
      )}
    </div>
  );
}
