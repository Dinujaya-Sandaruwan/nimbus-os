import { parseSheetA1, type RangeRef } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import type { Chart, ChartData, ChartSeries, ChartText } from '../../shared/model/charts';
import type { Sheet } from '../../shared/model/sheet';
import { getStyle } from '../../shared/model/styles';
import { isCellError, type CellValue } from '../../shared/model/values';
import { sheetByName, type Workbook } from '../../shared/model/workbook';
import { formatKind } from '../../shared/format/formatCode';
import { formatValue } from '../../shared/format/numberFormat';

/**
 * A chart's references read against the workbook: the numbers and labels
 * ChartView draws. A chart is drawn from these alone, so a caller can also
 * build them from a file's cached values or a preview's sample data.
 */

export interface ResolvedSeries {
  name: string;
  /** Values by point; null for an empty cell (or one holding an error). */
  values: (number | null)[];
  /** Category labels by point, as their cells show them. */
  categories: string[];
  /** Category (or X) values as numbers, for date axes and scatter charts; null when not a number. */
  xValues: (number | null)[];
  bubbleSizes?: (number | null)[];
  /** The values' number format ("Linked to source"); General without one. */
  formatCode: string;
  /** The categories' number format. */
  categoryFormat: string;
}

export interface ResolvedChart {
  series: ResolvedSeries[];
  /** The category axis' labels: the first series with categories, or 1, 2, 3... */
  categories: string[];
  /** Every category is a date, so an automatic axis spreads them by date. */
  dateCategories: boolean;
  /** The workbook's date system, for formatting dates on axes and labels. */
  date1904: boolean;
  /** The chart title read from its cell, when it names one. */
  title?: string;
}

interface ReadCell {
  value: CellValue;
  format: string;
}

/** The cells a reference covers, row by row, skipping hidden ones when `visibleOnly`. */
function readRef(
  workbook: Workbook,
  ref: string,
  visibleOnly: boolean,
  fallbackSheet?: Sheet,
): ReadCell[] | null {
  // A union, as `(Sheet1!$A$1:$A$3,Sheet1!$A$5)`, reads its parts in turn.
  const text = ref.trim().replace(/^=/, '');
  if (text.startsWith('(') && text.endsWith(')')) {
    const cells: ReadCell[] = [];
    for (const part of splitUnion(text.slice(1, -1))) {
      const read = readRef(workbook, part, visibleOnly, fallbackSheet);
      if (!read) return null;
      cells.push(...read);
    }
    return cells;
  }
  const parsed = parseSheetA1(text);
  if (!parsed || parsed.sheetEnd !== undefined) return null;
  const sheet = parsed.sheet === undefined ? fallbackSheet : sheetByName(workbook, parsed.sheet);
  if (!sheet) return null;
  return readRange(workbook, sheet, parsed.ref, visibleOnly);
}

function splitUnion(text: string): string[] {
  const parts: string[] = [];
  let quoted = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "'") quoted = !quoted;
    else if (text[i] === ',' && !quoted) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function readRange(
  workbook: Workbook,
  sheet: Sheet,
  range: RangeRef,
  visibleOnly: boolean,
): ReadCell[] {
  const cells: ReadCell[] = [];
  // Whole columns and rows read only as far as the data goes.
  let bottom = range.bottom;
  let right = range.right;
  if (bottom - range.top > 100_000 || right - range.left > 10_000) {
    let lastRow = range.top;
    let lastCol = range.left;
    for (const [row, cols] of sheet.cells)
      for (const [col, cell] of cols)
        if (cell.value !== null && row >= range.top && col >= range.left) {
          if (row <= bottom) lastRow = Math.max(lastRow, row);
          if (col <= right) lastCol = Math.max(lastCol, col);
        }
    bottom = Math.min(bottom, lastRow);
    right = Math.min(right, lastCol);
  }
  for (let row = range.top; row <= bottom; row++) {
    if (visibleOnly && sheet.hiddenRows.has(row)) continue;
    for (let col = range.left; col <= right; col++) {
      if (visibleOnly && sheet.hiddenCols.has(col)) continue;
      const cell = getCell(sheet, row, col);
      const style = cell?.style ?? sheet.rowStyles.get(row) ?? sheet.colStyles.get(col);
      cells.push({ value: cell?.value ?? null, format: getStyle(workbook.styles, style).numFmt });
    }
  }
  return cells;
}

/** A value as a chart plots it: numbers as they are, text and logicals as zero, blanks and errors as gaps. */
function plotted(value: CellValue | string | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (isCellError(value)) return null;
  return 0;
}

interface DataRead {
  cells: ReadCell[];
}

function readData(
  workbook: Workbook,
  data: ChartData | undefined,
  visibleOnly: boolean,
): DataRead | null {
  if (!data) return null;
  if (data.ref) {
    const cells = readRef(workbook, data.ref, visibleOnly);
    if (cells) return { cells };
  }
  if (data.literal) {
    const format = data.formatCode ?? 'General';
    return { cells: data.literal.map((value) => ({ value, format })) };
  }
  return null;
}

/** A series name as the legend shows it: typed, read from its cell, or "Series2". */
export function seriesName(workbook: Workbook, name: ChartText | undefined, index: number): string {
  if (name?.ref) {
    const cells = readRef(workbook, name.ref, false);
    if (cells?.length) {
      const text = cells
        .map((cell) => formatValue(cell.value, cell.format, dateOptions(workbook)).text)
        .join(' ');
      if (text) return text;
    }
  }
  return name?.text ?? `Series${String(index + 1)}`;
}

const dateOptions = (workbook: Workbook) =>
  ({ dateSystem: workbook.date1904 ? 1904 : 1900 }) as const;

/** One series read: values, labels and formats. */
export function resolveSeries(
  workbook: Workbook,
  series: ChartSeries,
  index: number,
  visibleOnly = true,
): ResolvedSeries {
  const values = readData(workbook, series.values, visibleOnly);
  const categories = readData(workbook, series.categories, visibleOnly);
  const sizes = readData(workbook, series.bubbleSizes, visibleOnly);
  const valueCells = values?.cells ?? [];
  const categoryCells = categories?.cells ?? [];
  const firstNumber = valueCells.find((cell) => typeof cell.value === 'number');
  const firstCategory = categoryCells.find((cell) => cell.value !== null);
  const options = dateOptions(workbook);
  // A series' points run as far as its values do; missing labels count on from 1.
  const labels = valueCells.map((_, i) => {
    const cell = categoryCells[i];
    if (!cell) return categoryCells.length ? '' : String(i + 1);
    return formatValue(cell.value, cell.format, options).text;
  });
  return {
    name: seriesName(workbook, series.name, index),
    values: valueCells.map((cell) => plotted(cell.value)),
    categories: labels,
    xValues: valueCells.map((_, i) => {
      const cell = categoryCells[i];
      return categoryCells.length
        ? cell && typeof cell.value === 'number'
          ? cell.value
          : null
        : i + 1;
    }),
    bubbleSizes: sizes ? valueCells.map((_, i) => plotted(sizes.cells[i]?.value)) : undefined,
    formatCode: series.values.formatCode ?? firstNumber?.format ?? 'General',
    categoryFormat: series.categories?.formatCode ?? firstCategory?.format ?? 'General',
  };
}

/** Every series of `chart` read against `workbook`. */
export function resolveChart(workbook: Workbook, chart: Chart): ResolvedChart {
  const series = chart.series.map((s, i) => resolveSeries(workbook, s, i, chart.plotVisibleOnly));
  const longest = Math.max(0, ...series.map((s) => s.values.length));
  const labelled = chart.series.findIndex((s) => s.categories);
  const source = series[labelled];
  const categories = Array.from({ length: longest }, (_, i) =>
    source ? (source.categories[i] ?? '') : String(i + 1),
  );
  const dateCategories =
    source !== undefined &&
    formatKind(source.categoryFormat) === 'date' &&
    source.xValues.some((x) => x !== null) &&
    source.xValues.every((x, i) => x !== null || source.categories[i] === '');
  const resolved: ResolvedChart = {
    series,
    categories,
    dateCategories,
    date1904: workbook.date1904,
  };
  if (chart.title?.ref) resolved.title = seriesName(workbook, { ref: chart.title.ref }, 0);
  return resolved;
}
