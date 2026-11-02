import type { ReactNode } from 'react';

import { RibbonGroup } from '@/components/office/RibbonGroup';

export interface ViewTabProps {
  /** Workbook Views' buttons. */
  views: ReactNode;
  /** Show's check boxes. */
  show: ReactNode;
  /** Zoom's buttons. */
  zoom: ReactNode;
  /** Window's buttons. */
  window: ReactNode;
}

/** View, in Excel's order; each group's controls come from the feature that owns them. */
export function ViewTab({ views, show, zoom, window }: ViewTabProps) {
  return (
    <>
      <RibbonGroup label="Workbook Views">{views}</RibbonGroup>
      <RibbonGroup label="Show">{show}</RibbonGroup>
      <RibbonGroup label="Zoom">{zoom}</RibbonGroup>
      <RibbonGroup label="Window">{window}</RibbonGroup>
    </>
  );
}
