import { useEffect, useMemo } from 'react';

import type { TabDef } from '@/components/office/OfficeRibbon';

import { ChartDesign, ChartFormat, selectedChart } from '../../features/charts';
import { PivotAnalyze, PivotDesign, selectedPivot } from '../../features/pivot';
import { TableDesign, useActiveTable } from '../../features/tables';
import { useSheets, useSheetsStore } from '../../shared/store/store';

import { ribbonTabs } from './tabs';

const TABLE_TABS: TabDef[] = [
  {
    id: 'table-design',
    label: 'Table Design',
    keyTip: 'JT',
    contextual: true,
    content: <TableDesign />,
  },
];

const NO_TABS: TabDef[] = [];

const CHART_TABS: TabDef[] = [
  {
    id: 'chart-design',
    label: 'Chart Design',
    keyTip: 'JC',
    contextual: true,
    content: <ChartDesign />,
  },
  {
    id: 'chart-format',
    label: 'Format',
    keyTip: 'JA',
    contextual: true,
    content: <ChartFormat />,
  },
];

const PIVOT_TABS: TabDef[] = [
  {
    id: 'pivot-analyze',
    label: 'PivotTable Analyze',
    keyTip: 'JT',
    contextual: true,
    content: <PivotAnalyze />,
  },
  {
    id: 'pivot-design',
    label: 'Design',
    keyTip: 'JY',
    contextual: true,
    content: <PivotDesign />,
  },
];

/**
 * The ribbon's tabs: the standard ones, then the contextual tabs for what
 * the selection is in, as Table Design while it's in a table and
 * PivotTable Analyze and Design while it's in a PivotTable, and Chart
 * Design and Format while a chart is picked. When a contextual tab
 * that was showing goes, Home shows instead.
 */
export function useRibbonTabs(): TabDef[] {
  const store = useSheetsStore();
  const base = useMemo(() => ribbonTabs(), []);
  const inTable = useActiveTable() !== undefined;
  const inPivot = useSheets((state) => selectedPivot(state) !== undefined);
  const inChart = useSheets((state) => selectedChart(state) !== undefined);
  const contextual = inChart ? CHART_TABS : inTable ? TABLE_TABS : inPivot ? PIVOT_TABS : NO_TABS;
  useEffect(() => {
    const { tab } = store.getState();
    const showing =
      base.some((each) => each.id === tab) || contextual.some((each) => each.id === tab);
    if (!showing) store.getState().set({ tab: 'home' });
  }, [store, base, contextual]);
  return useMemo(() => [...base, ...contextual], [base, contextual]);
}
