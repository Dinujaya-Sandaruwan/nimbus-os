import type { SheetAxes } from '../../shared/layout/axes';
import { columnLeft, rowTop } from '../../shared/model/anchor';
import type { IndexSpan } from '../../shared/model/pageSetup';
import type { Sheet } from '../../shared/model/sheet';
import type { Workbook } from '../../shared/model/workbook';

import { ChartView } from './ChartView';
import styles from './ChartLayer.module.css';
import { resolveChart } from './resolve';

/**
 * A sheet's charts over a block of its cells, at full size with nothing to
 * click, for printing. A chart that crosses a page's edge is cut there and
 * goes on on the next page, as the cells under it do.
 */
export function StaticCharts({
  sheet,
  workbook,
  axes,
  rows,
  cols,
}: {
  sheet: Sheet;
  workbook: Workbook;
  /** The sheet's axes at 100%. */
  axes: SheetAxes;
  rows: IndexSpan;
  cols: IndexSpan;
}) {
  const baseX = axes.cols.offset(cols.first);
  const baseY = axes.rows.offset(rows.first);
  const width = axes.cols.offset(cols.last + 1) - baseX;
  const height = axes.rows.offset(rows.last + 1) - baseY;
  return (sheet.charts ?? []).map((chart) => {
    const { from, to } = chart.anchor;
    const left = columnLeft(sheet, from.col) + from.colOffset - baseX;
    const top = rowTop(sheet, from.row) + from.rowOffset - baseY;
    const chartWidth = columnLeft(sheet, to.col) + to.colOffset - baseX - left;
    const chartHeight = rowTop(sheet, to.row) + to.rowOffset - baseY - top;
    if (chartWidth <= 0 || chartHeight <= 0) return null;
    if (left >= width || top >= height || left + chartWidth <= 0 || top + chartHeight <= 0)
      return null;
    return (
      <div
        key={chart.id}
        className={styles.printed}
        style={{ left, top, width: chartWidth, height: chartHeight }}
      >
        <ChartView
          chart={chart}
          data={resolveChart(workbook, chart)}
          width={chartWidth}
          height={chartHeight}
          theme={workbook.theme}
          preview
        />
      </div>
    );
  });
}
