import { useMemo } from 'react';

import { useSheets, useSheetsStore } from '../../shared/store/store';
import { selectedChart } from './commands';
import { resolveChart } from './resolve';

/** The chart picked on the sheet showing, with its data read as the cells stand; it follows edits. */
export function useSelectedChart() {
  const store = useSheetsStore();
  const revision = useSheets((state) => state.revision);
  useSheets((state) => state.drawing);
  useSheets((state) => state.activeSheet);
  const picked = selectedChart(store.getState());
  const chart = picked?.chart;
  const workbook = store.getState().engine.workbook;
  // The revision stands in for the cells the chart reads, which change in place.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => chart && resolveChart(workbook, chart), [workbook, chart, revision]);
  return picked && data ? { ...picked, data, workbook } : undefined;
}
