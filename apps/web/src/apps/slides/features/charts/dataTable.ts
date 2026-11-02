/** A chart's figures while they're being edited in a grid. */
import type { ChartElement, ChartSeries } from '../../shared/model/types';

export interface ChartData {
  categories: string[];
  series: { name: string; values: string[]; color?: string }[];
}

export function dataOf(chart: ChartElement): ChartData {
  return {
    categories: [...chart.categories],
    series: chart.series.map((series) => ({
      name: series.name,
      values: chart.categories.map((_, index) => {
        const value = series.values[index];
        return value === undefined ? '' : String(value);
      }),
      ...(series.color ? { color: series.color } : {}),
    })),
  };
}

export function addRow(data: ChartData): ChartData {
  return {
    categories: [...data.categories, `Category ${data.categories.length + 1}`],
    series: data.series.map((series) => ({ ...series, values: [...series.values, ''] })),
  };
}

export function removeRow(data: ChartData, at: number): ChartData {
  if (data.categories.length <= 1) return data;
  return {
    categories: data.categories.filter((_, index) => index !== at),
    series: data.series.map((series) => ({
      ...series,
      values: series.values.filter((_, index) => index !== at),
    })),
  };
}

export function addSeries(data: ChartData): ChartData {
  return {
    categories: data.categories,
    series: [
      ...data.series,
      { name: `Series ${data.series.length + 1}`, values: data.categories.map(() => '') },
    ],
  };
}

export function removeSeries(data: ChartData, at: number): ChartData {
  if (data.series.length <= 1) return data;
  return { categories: data.categories, series: data.series.filter((_, index) => index !== at) };
}

/** Back to figures: anything that isn't a number counts as nothing. */
export function applyData(chart: ChartElement, data: ChartData): ChartElement {
  const series: ChartSeries[] = data.series.map((each) => ({
    name: each.name,
    values: each.values.map((text) => {
      const value = Number.parseFloat(text.replace(/,/g, ''));
      return Number.isFinite(value) ? value : 0;
    }),
    ...(each.color ? { color: each.color } : {}),
  }));
  return { ...chart, categories: data.categories, series };
}
