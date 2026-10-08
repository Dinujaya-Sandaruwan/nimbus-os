import { useState } from 'react';

import { useSheets, useSheetsStore } from '../../shared/store/store';
import { chartSource, draftSelectionChart, insertChart } from './commands';
import { InsertChartDialog } from './InsertChartDialog';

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
