import { parseSheetA1, rangeToA1, sheetPrefix } from '../../shared/model/address';
import type { Chart, ChartData, ChartSeries, ChartText } from '../../shared/model/charts';
import { sheetByName, type Workbook } from '../../shared/model/workbook';
import { chartSourceRange } from './detectSeries';
import { setChartData } from './editChart';

/**
 * Select Data Source's edits: the chart data range, the series list (Add,
 * Edit, Remove, Move Up/Down) and the category labels, in the `=Sheet1!$B$2:$B$5`
 * text its boxes show.
 */

/** Chart data range as the box shows it, or empty when the series don't tile one block. */
export function dataRangeText(chart: Chart): string {
  const source = chartSourceRange(chart.series);
  return source ? `=${sheetPrefix(source.sheet)}${rangeToA1(source.range, true)}` : '';
}

/**
 * A reference typed in a Select Data box: `=Sheet1!$B$2:$B$5`, or without
 * its sheet (read on `sheet`). Normalised to an absolute reference with
 * its sheet; undefined when it doesn't read or names no sheet there is.
 */
export function readRefText(workbook: Workbook, text: string, sheet: string): string | undefined {
  const trimmed = text.trim().replace(/^=/, '');
  const parsed = parseSheetA1(trimmed);
  if (!parsed || parsed.sheetEnd !== undefined) return undefined;
  const target = sheetByName(workbook, parsed.sheet ?? sheet);
  if (!target) return undefined;
  return `${sheetPrefix(target.name)}${rangeToA1(parsed.ref, true)}`;
}

/** The chart's series read afresh from a typed data range; undefined when it doesn't read. */
export function applyDataRange(
  workbook: Workbook,
  chart: Chart,
  text: string,
  sheet: string,
): Chart | undefined {
  const ref = readRefText(workbook, text, sheet);
  const parsed = ref ? parseSheetA1(ref) : undefined;
  const target = parsed?.sheet ? sheetByName(workbook, parsed.sheet) : undefined;
  if (!parsed || !target) return undefined;
  return setChartData(workbook, chart, target, parsed.ref);
}

/** Data as its box shows it: `=Sheet1!$B$2:$B$5`, or literals as `={1,2,3}`. */
export function dataText(data: ChartData | undefined): string {
  if (!data) return '';
  if (data.ref) return `=${data.ref}`;
  if (data.literal)
    return `={${data.literal
      .map((value) => (typeof value === 'string' ? `"${value}"` : String(value ?? '')))
      .join(',')}}`;
  return '';
}

/** Data typed in a box: a reference, or `={1,2,3}`; undefined when it doesn't read. */
export function readDataText(
  workbook: Workbook,
  text: string,
  sheet: string,
): ChartData | undefined {
  const trimmed = text.trim();
  const literal = /^=?\{(.*)\}$/.exec(trimmed);
  if (literal) {
    const items = (literal[1] ?? '').split(',').map((item) => item.trim());
    return {
      literal: items.map((item) => {
        if (item === '') return null;
        if (/^".*"$/.test(item)) return item.slice(1, -1);
        const number = Number(item);
        return Number.isFinite(number) ? number : item;
      }),
    };
  }
  const ref = readRefText(workbook, trimmed, sheet);
  return ref ? { ref } : undefined;
}

/** A series name as Edit Series shows it: a reference, or typed text. */
export function nameText(name: ChartText | undefined): string {
  if (name?.ref) return `=${name.ref}`;
  return name?.text ?? '';
}

/** A typed series name: `=Sheet1!$B$1` reads the cell, anything else is the name itself. */
export function readNameText(
  workbook: Workbook,
  text: string,
  sheet: string,
): ChartText | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('=')) {
    const ref = readRefText(workbook, trimmed, sheet);
    if (ref) return { ref };
    return { text: trimmed.slice(1).replace(/^"(.*)"$/, '$1') };
  }
  return { text: trimmed };
}

/** Add a series; a new one shares the others' category labels, as Excel's does. */
export function addSeries(chart: Chart, series: ChartSeries): Chart {
  const categories = chart.series[0]?.categories;
  const added = series.categories || !categories ? series : { ...series, categories };
  return { ...chart, series: [...chart.series, added] };
}

/** Replace series `index` (Edit Series). */
export function replaceSeries(chart: Chart, index: number, series: ChartSeries): Chart {
  return { ...chart, series: chart.series.map((s, i) => (i === index ? series : s)) };
}

export function removeSeries(chart: Chart, index: number): Chart {
  return { ...chart, series: chart.series.filter((_s, i) => i !== index) };
}

/** Move series `index` up (-1) or down (1) the plotting order. */
export function moveSeries(chart: Chart, index: number, step: -1 | 1): Chart {
  const to = index + step;
  const moved = chart.series[index];
  if (!moved || to < 0 || to >= chart.series.length) return chart;
  const series = chart.series.filter((_s, i) => i !== index);
  series.splice(to, 0, moved);
  return { ...chart, series };
}

/** Horizontal (Category) Axis Labels > Edit: every series reads its labels from `data`. */
export function setCategories(chart: Chart, data: ChartData | undefined): Chart {
  return {
    ...chart,
    series: chart.series.map(({ categories: _old, ...rest }) =>
      data ? { ...rest, categories: data } : rest,
    ),
  };
}
