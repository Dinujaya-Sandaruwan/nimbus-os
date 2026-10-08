import { useState } from 'react';

import { useSheets, useSheetsStore } from '../../shared/store/store';
import {
  chartSource,
  draftSelectionChart,
  insertChart,
  selectChart,
  selectedChart,
  updateChart,
} from './commands';
import { InsertChartDialog } from './InsertChartDialog';
import { SelectDataDialog } from './SelectDataDialog';

/**
 * The chart dialogs as the app shows them: each reads what it needs from
 * the window's store when it opens and makes its change through the chart
 * commands.
 */

/**
 * Insert Chart, from the selection as it stood on opening. Its target is
 * "recommended", or "all:" and the type to open on.
 */
export function InsertChartHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget) ?? 'recommended';
  const [opened] = useState(() => {
    const state = store.getState();
    return { chart: draftSelectionChart(state), source: chartSource(state) };
  });
  const [tab, kind] = target.split(':');
  return (
    <InsertChartDialog
      workbook={store.getState().engine.workbook}
      chart={opened.chart}
      source={opened.source}
      theme={store.getState().engine.workbook.theme}
      initialTab={tab === 'all' ? 'all' : 'recommended'}
      initialKind={kind === '' ? undefined : kind}
      onOk={(chart) => {
        onClose();
        insertChart(store, chart);
      }}
      onCancel={onClose}
    />
  );
}

/** Change Chart Type, on the chart picked. */
export function ChangeChartTypeHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [opened] = useState(() => selectedChart(store.getState()));
  if (!opened) return null;
  const { workbook } = store.getState().engine;
  return (
    <InsertChartDialog
      workbook={workbook}
      chart={opened.chart}
      mode="change"
      theme={workbook.theme}
      onOk={(chart) => {
        onClose();
        updateChart(store, chart, 'Change Chart Type');
        selectChart(store, chart.id);
      }}
      onCancel={onClose}
    />
  );
}

/** Select Data Source, on the chart picked. */
export function SelectDataHost({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [opened] = useState(() => selectedChart(store.getState()));
  if (!opened) return null;
  return (
    <SelectDataDialog
      workbook={store.getState().engine.workbook}
      chart={opened.chart}
      sheet={opened.sheet.name}
      onOk={(chart) => {
        onClose();
        updateChart(store, chart, 'Select Data');
        selectChart(store, chart.id);
      }}
      onCancel={onClose}
    />
  );
}
