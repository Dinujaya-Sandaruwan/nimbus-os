/** Insert › Chart, and Chart Design while a chart's selected. */
import {
  AreaChart,
  BarChart3,
  BarChartHorizontal,
  ChartColumnStacked,
  ChartPie,
  Donut,
  LineChart,
  ListTree,
  Sheet,
  Tag,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import type { ChartElement, ChartType } from '../../shared/model/types';
import { selectedElements, useSlides, useSlidesApi } from '../../shared/store/store';

import { CHART_TYPES, newChart } from './newChart';

const ICONS: Record<ChartType, ReactNode> = {
  column: <BarChart3 size={16} />,
  bar: <BarChartHorizontal size={16} />,
  line: <LineChart size={16} />,
  area: <AreaChart size={16} />,
  pie: <ChartPie size={16} />,
  doughnut: <Donut size={16} />,
};

export function InsertChartButton() {
  const store = useSlidesApi();
  return (
    <RibbonButton
      label="Chart"
      size="large"
      icon={<BarChart3 size={24} />}
      tip="Add a chart, then fill in its figures."
      menu={() =>
        CHART_TYPES.map(({ type, label }) => ({
          label,
          icon: ICONS[type],
          onSelect: () => newChart(store, type),
        }))
      }
    />
  );
}

function useChart(): ChartElement | null {
  return useSlides(
    useShallow((state) => {
      const [first, more] = selectedElements(state);
      return first?.kind === 'chart' && !more ? first : null;
    }),
  );
}

export function ChartDesignTab() {
  const store = useSlidesApi();
  const chart = useChart();
  if (!chart) return null;
  const change = (patch: Partial<ChartElement>, label: string) =>
    store
      .getState()
      .updateElements(
        [chart.id],
        (element) => (element.kind === 'chart' ? { ...element, ...patch } : element),
        label,
      );
  const round = chart.chartType === 'pie' || chart.chartType === 'doughnut';
  const canStack = !round && chart.chartType !== 'line';
  const grouping = chart.grouping ?? 'clustered';
  const legendEntry = (value: ChartElement['legend'], label: string) => ({
    label,
    checked: chart.legend === value,
    onSelect: () => change({ legend: value }, 'Legend'),
  });
  const stack = (value: NonNullable<ChartElement['grouping']>, label: string) => ({
    label,
    checked: grouping === value,
    onSelect: () => change({ grouping: value }, label),
  });
  return (
    <>
      <RibbonGroup label="Type">
        <RibbonButton
          label="Change Chart Type"
          size="large"
          icon={ICONS[chart.chartType]}
          menu={() =>
            CHART_TYPES.map(({ type, label }) => ({
              label,
              icon: ICONS[type],
              checked: chart.chartType === type,
              onSelect: () => change({ chartType: type }, 'Change Chart Type'),
            }))
          }
        />
        <RibbonButton
          label="Stacking"
          size="large"
          icon={<ChartColumnStacked size={24} />}
          disabled={!canStack}
          tip="Put the series side by side or on top of each other."
          menu={() => [
            stack('clustered', 'Side by Side'),
            stack('stacked', 'Stacked'),
            stack('percent', '100% Stacked'),
          ]}
        />
      </RibbonGroup>
      <RibbonGroup label="Data">
        <RibbonButton
          label="Edit Data"
          size="large"
          icon={<Sheet size={24} />}
          tip="Change the figures behind the chart."
          onClick={() => store.getState().set({ dialog: 'chartData' })}
        />
      </RibbonGroup>
      <RibbonGroup label="Chart Layout">
        <RibbonButton
          label="Title"
          size="large"
          icon={<Type size={24} />}
          tip="Show a title on the chart, or take it away. Edit Data changes its words."
          pressed={!!chart.title}
          onClick={() => change({ title: chart.title ? '' : 'Chart Title' }, 'Chart Title')}
        />
        <RibbonButton
          label="Legend"
          size="large"
          icon={<ListTree size={24} />}
          menu={() => [
            legendEntry('none', 'None'),
            legendEntry('t', 'Top'),
            legendEntry('b', 'Bottom'),
            legendEntry('l', 'Left'),
            legendEntry('r', 'Right'),
          ]}
        />
        <RibbonButton
          label="Data Labels"
          size="large"
          icon={<Tag size={24} />}
          pressed={chart.labels === true}
          tip="Write each figure on the chart."
          onClick={() => change({ labels: !chart.labels }, 'Data Labels')}
        />
      </RibbonGroup>
    </>
  );
}
