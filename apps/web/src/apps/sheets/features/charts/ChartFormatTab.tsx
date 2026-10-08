import { anchorRect } from '../../shared/model/anchor';
import { useSheetsStore } from '../../shared/store/store';
import { FORMAT_CHART_PANE, moveChart, selectChart, updateChart } from './commands';
import { ChartFormatGroups } from './ChartRibbon';
import { useSelectedChart } from './useSelectedChart';

/**
 * The contextual Format tab, on the chart picked: the part to format and
 * Format Selection, shape fill, outline and effects, and the chart's size.
 */
export function ChartFormat() {
  const store = useSheetsStore();
  const picked = useSelectedChart();
  if (!picked) return null;
  const { sheet, chart, part, data, workbook } = picked;
  const rect = anchorRect(sheet, chart.anchor);
  return (
    <ChartFormatGroups
      chart={chart}
      data={data}
      part={part}
      theme={workbook.theme}
      onChange={(next) => updateChart(store, next)}
      onPartChange={(next) => selectChart(store, chart.id, next)}
      onFormatSelection={(next) => {
        selectChart(store, chart.id, next);
        store.getState().showPane(FORMAT_CHART_PANE);
      }}
      size={{ width: rect.width, height: rect.height }}
      onSize={(size) => moveChart(store, chart.id, { x: rect.x, y: rect.y, ...size })}
    />
  );
}
