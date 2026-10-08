import { useEffect } from 'react';

import { useSheetsStore } from '../../shared/store/store';
import { selectChart, updateChart } from './commands';
import { FormatChartPane } from './FormatChartPane';
import { useSelectedChart } from './useSelectedChart';

/** The Format pane for the chart picked, at its part; it closes when the chart is let go. */
export function FormatChartHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const picked = useSelectedChart();
  const gone = !picked;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);
  if (!picked) return null;
  const { chart, part, data, workbook } = picked;
  return (
    <FormatChartPane
      chart={chart}
      data={data}
      part={part ?? { kind: 'chartArea' }}
      theme={workbook.theme}
      onChange={(next) => updateChart(store, next)}
      onPartChange={(next) => selectChart(store, chart.id, next.kind === 'chartArea' ? null : next)}
      onClose={onClose}
    />
  );
}
