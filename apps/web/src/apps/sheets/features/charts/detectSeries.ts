import { parseSheetA1, rangeToA1, sheetPrefix, type RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { ChartSeries, ChartType } from '../../shared/model/charts';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle } from '../../shared/model/styles';
import type { Workbook } from '../../shared/model/workbook';
import { formatKind } from '../../shared/format/formatCode';

/**
 * Series from a selected range, picked as Excel picks them when a chart is
 * inserted:
 *
 * - A single cell grows to its current region (the block of filled cells
 *   round it).
 * - A blank top-left cell makes the first row and the first column labels.
 * - Otherwise the first row names the series when it holds only text, and
 *   the first column is the categories when it holds text or dates (a
 *   column of plain numbers, such as years, becomes a series, as Excel has
 *   it).
 * - A further column holding only text is left out while others hold numbers.
 * - Series run along the shorter side: more rows than columns plots
 *   series in columns, more columns than rows in rows (square: columns).
 * - Scatter and bubble charts take the first column (or row) as X values,
 *   and bubbles then pair each Y with the sizes after it.
 */

export type PlotBy = 'columns' | 'rows';

export interface SeriesLayout {
  plotBy: PlotBy;
  /** The first row (series in columns) or column holds series names. */
  headerRow: boolean;
  /** The first column holds the categories (or X values). */
  headerCol: boolean;
  /** What the categories are: text labels, dates (a date axis), or numbers. */
  categoryKind: 'text' | 'date' | 'number' | 'none';
}

export interface DetectedSeries extends SeriesLayout {
  sheet: string;
  range: RangeRef;
  series: ChartSeries[];
}

type CellKind = 'empty' | 'text' | 'number' | 'date';

/** What a cell holds, for telling labels from data. */
export function cellKind(workbook: Workbook, sheet: Sheet, row: number, col: number): CellKind {
  const cell = getCell(sheet, row, col);
  const value = cell?.value ?? null;
  if (value === null || value === '') return 'empty';
  if (typeof value !== 'number') return 'text';
  const styleId = cell?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
  return formatKind(getStyle(workbook.styles, styleId).numFmt) === 'date' ? 'date' : 'number';
}

const filled = (sheet: Sheet, row: number, col: number) => {
  const value = getCell(sheet, row, col)?.value ?? null;
  return value !== null && value !== '';
};

/**
 * The current region round a cell (Ctrl+A, Ctrl+Shift+8): the rectangle
 * that grows while any cell next to its edges, corners included, is filled.
 */
export function currentRegion(sheet: Sheet, row: number, col: number): RangeRef {
  const range = { top: row, left: col, bottom: row, right: col };
  const any = (top: number, left: number, bottom: number, right: number) => {
    for (let r = Math.max(0, top); r <= bottom; r++)
      for (let c = Math.max(0, left); c <= right; c++) if (filled(sheet, r, c)) return true;
    return false;
  };
  for (let grown = true; grown;) {
    grown = false;
    const { top, left, bottom, right } = range;
    if (top > 0 && any(top - 1, left - 1, top - 1, right + 1)) {
      range.top--;
      grown = true;
    }
    if (any(bottom + 1, left - 1, bottom + 1, right + 1)) {
      range.bottom++;
      grown = true;
    }
    if (left > 0 && any(top - 1, left - 1, bottom + 1, left - 1)) {
      range.left--;
      grown = true;
    }
    if (any(top - 1, right + 1, bottom + 1, right + 1)) {
      range.right++;
      grown = true;
    }
  }
  return range;
}

/** Where the headers are and which way series run, for `range`. */
export function seriesLayout(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  plotBy?: PlotBy,
  type: ChartType = 'column',
): SeriesLayout {
  const kind = (row: number, col: number) => cellKind(workbook, sheet, row, col);
  const height = range.bottom - range.top + 1;
  const width = range.right - range.left + 1;
  const row = (r: number, from: number) =>
    Array.from({ length: range.right - from + 1 }, (_, i) => kind(r, from + i));
  const column = (c: number, from: number) =>
    Array.from({ length: range.bottom - from + 1 }, (_, i) => kind(from + i, c));
  const labels = (kinds: CellKind[], dates: boolean) =>
    kinds.some((k) => k === 'text' || (dates && k === 'date')) &&
    kinds.every((k) => k !== 'number' && (dates || k !== 'date'));

  let headerRow: boolean;
  let headerCol: boolean;
  if (height > 1 && width > 1 && kind(range.top, range.left) === 'empty') {
    headerRow = headerCol = true;
  } else {
    headerCol = width > 1 && height > 0 && labels(column(range.left, range.top + 1), true);
    headerRow = height > 1 && labels(row(range.top, range.left + (headerCol ? 1 : 0)), false);
    // A one-column (or one-row) range: a label on top names its numbers.
    if (width === 1 && height > 1) {
      headerRow =
        kind(range.top, range.left) === 'text' &&
        column(range.left, range.top + 1).some((k) => k === 'number' || k === 'date');
      headerCol = false;
    }
  }
  // A single row of data with labels to its left reads across.
  if (height === 1 && width > 1) {
    headerCol = kind(range.top, range.left) === 'text';
    headerRow = false;
  }

  const dataRows = height - (headerRow ? 1 : 0);
  // Scatter and bubble charts spend the first column on X values whatever it holds.
  const xy = type === 'scatter' || type === 'bubble';
  const dataCols = width - (headerCol || (xy && width > 1) ? 1 : 0);
  const by = plotBy ?? (dataCols > dataRows ? 'rows' : 'columns');

  // The category labels are the first column for series in columns, the first row for series in rows.
  const categoryCells =
    by === 'columns'
      ? headerCol
        ? column(range.left, range.top + (headerRow ? 1 : 0))
        : []
      : headerRow
        ? row(range.top, range.left + (headerCol ? 1 : 0))
        : [];
  const categoryKind =
    categoryCells.length === 0 || categoryCells.every((k) => k === 'empty')
      ? 'none'
      : categoryCells.every((k) => k === 'date' || k === 'empty')
        ? 'date'
        : categoryCells.some((k) => k === 'text')
          ? 'text'
          : 'number';
  return { plotBy: by, headerRow, headerCol, categoryKind };
}

/**
 * The series Excel makes of `range` on `sheet` for a chart of `type`
 * (`plotBy` overrides the guess, as Switch Row/Column does). References
 * are absolute and name their sheet: `Sheet1!$B$2:$B$5`.
 */
export function seriesFromRange(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  type: ChartType = 'column',
  plotBy?: PlotBy,
): DetectedSeries {
  if (range.top === range.bottom && range.left === range.right)
    range = currentRegion(sheet, range.top, range.left);
  const layout = seriesLayout(workbook, sheet, range, plotBy, type);
  const prefix = sheetPrefix(sheet.name);
  const ref = (r: RangeRef) => prefix + rangeToA1(r, true);

  // Lay the range out as lines (series candidates) across a label line.
  const byColumns = layout.plotBy === 'columns';
  const nameAt = byColumns ? layout.headerRow : layout.headerCol;
  const labelAt = byColumns ? layout.headerCol : layout.headerRow;
  const lineStart = byColumns ? range.left : range.top;
  const lineEnd = byColumns ? range.right : range.bottom;
  const pointStart = (byColumns ? range.top : range.left) + (nameAt ? 1 : 0);
  const pointEnd = byColumns ? range.bottom : range.right;
  const nameIndex = byColumns ? range.top : range.left;
  const lineRange = (line: number, from: number, to: number): RangeRef =>
    byColumns
      ? { top: from, bottom: to, left: line, right: line }
      : { top: line, bottom: line, left: from, right: to };

  const xy = type === 'scatter' || type === 'bubble';
  // Scatter takes the first line as X even when it holds numbers.
  const xLine = labelAt || (xy && lineEnd > lineStart) ? lineStart : undefined;
  const categories =
    xLine === undefined || pointEnd < pointStart
      ? undefined
      : { ref: ref(lineRange(xLine, pointStart, pointEnd)) };
  const candidates: number[] = [];
  for (let line = xLine === undefined ? lineStart : lineStart + 1; line <= lineEnd; line++)
    candidates.push(line);
  // A column of words beside the numbers has nothing to plot: it would only draw flat at zero.
  const hasNumbers = (line: number) => {
    for (let point = pointStart; point <= pointEnd; point++) {
      const kind = byColumns
        ? cellKind(workbook, sheet, point, line)
        : cellKind(workbook, sheet, line, point);
      if (kind === 'number' || kind === 'date') return true;
    }
    return false;
  };
  const plotted = candidates.filter(hasNumbers);
  const lines = plotted.length > 0 ? plotted : candidates;

  const series: ChartSeries[] = [];
  const name = (line: number) =>
    nameAt ? { ref: ref(lineRange(line, nameIndex, nameIndex)) } : undefined;
  const values = (line: number) => ({ ref: ref(lineRange(line, pointStart, pointEnd)) });
  if (type === 'bubble') {
    for (let i = 0; i < lines.length; i += 2) {
      const line = lines[i] ?? 0;
      const sizes = lines[i + 1];
      series.push({
        name: name(line),
        categories,
        values: values(line),
        bubbleSizes: sizes === undefined ? undefined : values(sizes),
      });
    }
  } else {
    for (const line of lines) series.push({ name: name(line), categories, values: values(line) });
  }
  return {
    ...layout,
    categoryKind: xLine === undefined ? 'none' : layout.categoryKind,
    sheet: sheet.name,
    range,
    series: series.map(stripUndefined),
  };
}

function stripUndefined(series: ChartSeries): ChartSeries {
  const out: ChartSeries = { values: series.values };
  if (series.name) out.name = series.name;
  if (series.categories) out.categories = series.categories;
  if (series.bubbleSizes) out.bubbleSizes = series.bubbleSizes;
  return out;
}

/**
 * The one block of cells a chart's series were read from, as Select Data
 * Source shows it in Chart data range; null when the series don't tile a
 * rectangle on one sheet (Excel then leaves the box empty).
 */
export function chartSourceRange(
  series: readonly ChartSeries[],
): { sheet: string; range: RangeRef } | null {
  let sheet: string | undefined;
  let range: RangeRef | undefined;
  let cells = 0;
  const seen = new Set<string>();
  const add = (text: string | undefined) => {
    if (text === undefined || seen.has(text)) return true;
    seen.add(text);
    const parsed = parseSheetA1(text);
    if (!parsed?.sheet || parsed.sheetEnd !== undefined) return false;
    if (sheet !== undefined && parsed.sheet !== sheet) return false;
    sheet = parsed.sheet;
    const { top, left, bottom, right } = parsed.ref;
    cells += (bottom - top + 1) * (right - left + 1);
    range = range
      ? {
          top: Math.min(range.top, top),
          left: Math.min(range.left, left),
          bottom: Math.max(range.bottom, bottom),
          right: Math.max(range.right, right),
        }
      : { top, left, bottom, right };
    return true;
  };
  for (const s of series)
    if (
      !add(s.name?.ref) ||
      !add(s.categories?.ref) ||
      !add(s.values.ref) ||
      !add(s.bubbleSizes?.ref) ||
      (s.name?.text !== undefined && s.name.ref === undefined) ||
      s.values.ref === undefined
    )
      return null;
  if (sheet === undefined || !range) return null;
  const area = (range.bottom - range.top + 1) * (range.right - range.left + 1);
  // The parts tile the block, give or take its blank corner.
  return cells === area || cells === area - 1 ? { sheet, range } : null;
}

/** The other way of reading a range: Chart Design > Switch Row/Column. */
export function otherPlotBy(plotBy: PlotBy): PlotBy {
  return plotBy === 'columns' ? 'rows' : 'columns';
}

/** Which way a chart's series run through their block: series in columns read down. */
export function seriesPlotBy(series: readonly ChartSeries[]): PlotBy {
  const values = series[0]?.values.ref;
  const parsed = values ? parseSheetA1(values) : undefined;
  if (!parsed) return 'columns';
  const { top, left, bottom, right } = parsed.ref;
  return right > left && bottom === top ? 'rows' : 'columns';
}
