import type { Chart } from '../../shared/model/charts';
import type { CellValue } from '../../shared/model/values';
import { chartKind, createChartOfKind } from './chartKinds';
import { seriesFromRange } from './detectSeries';
import { resolveChart } from './resolve';
import { testSheet, type TestDate } from './testSheet';

/** A chart of subtype `kind` over `rows` from A1, resolved, for tests. */
export function testChart(
  kind: string,
  rows: (CellValue | TestDate | undefined)[][],
  edit?: (chart: Chart) => Chart,
) {
  const { workbook, sheet } = testSheet(rows);
  const spec = chartKind(kind);
  if (!spec) throw new Error(`no chart kind ${kind}`);
  const range = { top: 0, left: 0, bottom: rows.length - 1, right: (rows[0]?.length ?? 1) - 1 };
  const { series } = seriesFromRange(workbook, sheet, range, spec.type);
  const anchor = {
    from: { row: 0, col: 0, rowOffset: 0, colOffset: 0 },
    to: { row: 10, col: 5, rowOffset: 0, colOffset: 0 },
  };
  let chart = createChartOfKind(1, anchor, spec, series);
  if (edit) chart = edit(chart);
  return { workbook, sheet, chart, data: resolveChart(workbook, chart) };
}
