import { useEffect, useMemo } from 'react';

import type { TabDef } from '@/components/office/OfficeRibbon';

import { TableDesign, useActiveTable } from '../../features/tables';
import { useSheetsStore } from '../../shared/store/store';

import { ribbonTabs } from './tabs';

/**
 * The ribbon's tabs: the standard ones, then the contextual tabs for what
 * the selection is in, as Table Design while it's in a table. When a
 * contextual tab that was showing goes, Home shows instead.
 */
export function useRibbonTabs(): TabDef[] {
  const store = useSheetsStore();
  const base = useMemo(() => ribbonTabs(), []);
  const inTable = useActiveTable() !== undefined;
  useEffect(() => {
    if (!inTable && store.getState().tab === 'table-design') store.getState().set({ tab: 'home' });
  }, [store, inTable]);
  return useMemo(
    () =>
      inTable
        ? [
            ...base,
            {
              id: 'table-design',
              label: 'Table Design',
              keyTip: 'JT',
              contextual: true,
              content: <TableDesign />,
            },
          ]
        : base,
    [base, inTable],
  );
}
