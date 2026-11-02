import type { ReactNode } from 'react';

import { OfficeRibbon, type TabDef } from '@/components/office/OfficeRibbon';

import { useSheets, type RibbonTab } from '../../shared/store/store';

/**
 * Excel's ribbon: the Office ribbon on the window's store, which holds the
 * tab and whether the ribbon is collapsed. A click in a dropped-down
 * ribbon hands the keyboard back to the sheet.
 */
export function Ribbon({ tabs, start }: { tabs: TabDef[]; start?: ReactNode }) {
  const tab = useSheets((state) => state.tab);
  const collapsed = useSheets((state) => state.ribbonCollapsed);
  const set = useSheets((state) => state.set);
  const focus = useSheets((state) => state.focus);
  return (
    <OfficeRibbon
      tabs={tabs}
      tab={tab}
      onSelect={(id) => set({ tab: id as RibbonTab })}
      collapsed={collapsed}
      onCollapsedChange={(ribbonCollapsed) => set({ ribbonCollapsed })}
      onPeekDone={focus}
      start={start}
    />
  );
}
