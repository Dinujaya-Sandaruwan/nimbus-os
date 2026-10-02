import type { ReactNode } from 'react';

import { OfficeRibbon, type TabDef } from '@/components/office/OfficeRibbon';

import type { RibbonTab } from '../../shared/editor/store';
import { activeView, useWriter } from '../../shared/editor/store';

interface Props {
  tabs: TabDef[];
  /** Before the tabs, e.g. File. */
  start?: ReactNode;
  /** After the tabs, e.g. Comments. */
  end?: ReactNode;
}

/**
 * Word's ribbon: the Office ribbon on Writer's store, which holds the tab
 * and whether the ribbon is collapsed. A click in a dropped-down ribbon
 * hands focus back to the page.
 */
export function Ribbon({ tabs, start, end }: Props) {
  const tab = useWriter((state) => state.tab);
  const collapsed = useWriter((state) => state.ribbonCollapsed);
  const set = useWriter((state) => state.set);
  const view = useWriter(activeView);

  return (
    <OfficeRibbon
      tabs={tabs}
      tab={tab}
      onSelect={(id) => set({ tab: id as RibbonTab })}
      collapsed={collapsed}
      onCollapsedChange={(ribbonCollapsed) => set({ ribbonCollapsed })}
      onPeekDone={() => view?.focus()}
      start={start}
      end={end}
    />
  );
}
