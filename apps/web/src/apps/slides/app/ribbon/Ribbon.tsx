import { useState, type ReactNode } from 'react';

import { OfficeRibbon, type TabDef } from '@/components/office/OfficeRibbon';

/** The Office ribbon; a click in a dropped-down ribbon leaves the keyboard on the slide. */
export function Ribbon({
  tabs,
  start,
  tab,
  onTab,
}: {
  tabs: TabDef[];
  start?: ReactNode;
  tab: string;
  onTab: (id: string) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <OfficeRibbon
      tabs={tabs}
      tab={tab}
      onSelect={onTab}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
      start={start}
    />
  );
}
