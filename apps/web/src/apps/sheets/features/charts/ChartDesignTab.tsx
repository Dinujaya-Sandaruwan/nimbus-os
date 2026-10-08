import { useSheetsStore } from '../../shared/store/store';
import {
  CHANGE_CHART_TYPE,
  FORMAT_CHART_PANE,
  SELECT_CHART_DATA,
  selectChart,
  updateChart,
} from './commands';
import { canSwitchRowColumn, switchRowColumn } from './editChart';
import { ChartDesignGroups } from './ChartRibbon';
import { elementPart } from './selection';
import { useSelectedChart } from './useSelectedChart';

/**
 * The contextual Chart Design tab, on the chart picked: layouts, styles,
 * colours, Switch Row/Column, Select Data and Change Chart Type.
 */
export function ChartDesign() {
  const store = useSheetsStore();
  const picked = useSelectedChart();
  if (!picked) return null;
  const { chart, data, workbook } = picked;
  return (
    <ChartDesignGroups
      chart={chart}
      data={data}
      theme={workbook.theme}
      onChange={(next) => updateChart(store, next, 'Chart Design')}
      canSwitch={canSwitchRowColumn(workbook, chart)}
      onSwitchRowColumn={() =>
        updateChart(store, switchRowColumn(workbook, chart), 'Switch Row/Column')
      }
      onSelectData={() => store.getState().openDialog(SELECT_CHART_DATA)}
      onChangeType={() => store.getState().openDialog(CHANGE_CHART_TYPE)}
      onMoreOptions={(element) => {
        selectChart(store, chart.id, elementPart(element));
        store.getState().showPane(FORMAT_CHART_PANE);
      }}
    />
  );
}
