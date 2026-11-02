/** A new chart with sample figures, as PowerPoint starts one. */
import { newId, nextName } from '../../shared/model/ids';
import type { ChartElement, ChartType } from '../../shared/model/types';
import { addElement, type Store } from '../../shared/store/ops';
import { currentSurface } from '../../shared/store/store';

export const CHART_TYPES: { type: ChartType; label: string }[] = [
  { type: 'column', label: 'Column' },
  { type: 'bar', label: 'Bar' },
  { type: 'line', label: 'Line' },
  { type: 'area', label: 'Area' },
  { type: 'pie', label: 'Pie' },
  { type: 'doughnut', label: 'Doughnut' },
];

const isRound = (type: ChartType) => type === 'pie' || type === 'doughnut';

export function newChart(store: Store, type: ChartType): void {
  const state = store.getState();
  const { size } = state.deck;
  const w = Math.min(600, size.w * 0.75);
  const h = Math.min(360, size.h * 0.7);
  const round = isRound(type);
  const chart: ChartElement = {
    id: newId(),
    kind: 'chart',
    name: nextName('Chart', currentSurface(state).elements),
    x: (size.w - w) / 2,
    y: (size.h - h) / 2,
    w,
    h,
    chartType: type,
    title: round ? 'Sales' : 'Chart Title',
    legend: round ? 'r' : 'b',
    categories: round
      ? ['1st Qtr', '2nd Qtr', '3rd Qtr', '4th Qtr']
      : ['Category 1', 'Category 2', 'Category 3', 'Category 4'],
    series: round
      ? [{ name: 'Sales', values: [8.2, 3.2, 1.4, 1.2] }]
      : [
          { name: 'Series 1', values: [4.3, 2.5, 3.5, 4.5] },
          { name: 'Series 2', values: [2.4, 4.4, 1.8, 2.8] },
          { name: 'Series 3', values: [2, 2, 3, 5] },
        ],
  };
  addElement(store, chart, 'Insert Chart');
}
