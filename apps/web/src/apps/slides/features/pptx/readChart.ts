/** A chart part read into the simple model Slides draws. */
import type { ChartElement, ChartSeries, ChartType } from '../../shared/model/types';

import type { PartReader } from './readContext';
import { readColor } from './schemeColors';
import { attr, deep, kid, kids, numAttr, path } from './xml';

type ChartData = Pick<
  ChartElement,
  'chartType' | 'grouping' | 'title' | 'legend' | 'labels' | 'categories' | 'series'
>;

const val = (el: Element | null | undefined) => attr(el, 'val');

function cachedPoints(cache: Element | null): string[] {
  const out: string[] = [];
  for (const point of kids(cache, 'pt')) {
    const index = numAttr(point, 'idx');
    if (index !== undefined) out[index] = kid(point, 'v')?.textContent ?? '';
  }
  return out;
}

function cacheOf(el: Element | null): Element | null {
  return (
    path(el, 'strRef', 'strCache') ??
    path(el, 'numRef', 'numCache') ??
    path(el, 'multiLvlStrRef', 'multiLvlStrCache', 'lvl') ??
    kid(el, 'strLit') ??
    kid(el, 'numLit')
  );
}

export function readChartPart(root: Element, part: PartReader): ChartData | null {
  const plot = path(root, 'chart', 'plotArea');
  const groups = kids(plot).filter((child) => child.localName.endsWith('Chart'));
  const first = groups[0];
  if (!first) return null;
  const names: Record<string, ChartType> = {
    barChart: val(kid(first, 'barDir')) === 'bar' ? 'bar' : 'column',
    bar3DChart: val(kid(first, 'barDir')) === 'bar' ? 'bar' : 'column',
    lineChart: 'line',
    line3DChart: 'line',
    areaChart: 'area',
    area3DChart: 'area',
    pieChart: 'pie',
    pie3DChart: 'pie',
    doughnutChart: 'doughnut',
  };
  const chartType = names[first.localName];
  if (!chartType) return null;
  if (groups.length > 1)
    part.source.warnings.add('Combination charts show only their first kind of series.');

  const groupingName = val(kid(first, 'grouping'));
  const grouping =
    groupingName === 'stacked'
      ? ('stacked' as const)
      : groupingName === 'percentStacked'
        ? ('percent' as const)
        : ('clustered' as const);
  const serNodes = kids(first, 'ser');
  const categories = cachedPoints(cacheOf(kid(serNodes[0], 'cat')));
  const series: ChartSeries[] = serNodes.map((node, index) => {
    const raw = cachedPoints(cacheOf(kid(node, 'val')));
    const color =
      readColor(kid(kid(node, 'spPr'), 'solidFill'), part.clrMap) ??
      readColor(path(node, 'spPr', 'ln', 'solidFill'), part.clrMap);
    return {
      name: cachedPoints(cacheOf(kid(node, 'tx')))[0] ?? `Series ${index + 1}`,
      values: Array.from({ length: Math.max(raw.length, categories.length) }, (_, at) =>
        Number(raw[at] ?? NaN),
      ),
      ...(color ? { color: color.color } : {}),
    };
  });
  const count = Math.max(0, ...series.map((each) => each.values.length));
  const titleEl = path(root, 'chart', 'title');
  const title = deep(titleEl, 't')
    .map((text) => text.textContent)
    .join('');
  const legend = val(path(root, 'chart', 'legend', 'legendPos'));
  const labelsOn = deep(first, 'dLbls').some(
    (labels) => val(kid(labels, 'showVal')) === '1' || val(kid(labels, 'showPercent')) === '1',
  );
  return {
    chartType,
    grouping,
    ...(title ? { title } : {}),
    legend: path(root, 'chart', 'legend')
      ? legend === 'r' || legend === 'b' || legend === 't' || legend === 'l'
        ? legend
        : 'r'
      : 'none',
    ...(labelsOn ? { labels: true } : {}),
    categories: Array.from(
      { length: Math.max(count, categories.length) },
      (_, at) => categories[at] ?? String(at + 1),
    ),
    series,
  };
}
