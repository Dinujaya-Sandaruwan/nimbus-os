import type { ReactNode } from 'react';

import { RibbonGroup } from '@/components/office/RibbonGroup';

/** Insert, in Excel's order: tables, charts, links, comments and text. */
export function InsertTab({
  pivotTable,
  recommendedPivots,
  table,
  charts,
  link,
  comment,
  headerFooter,
}: {
  /** PivotTable, which opens Create PivotTable. */
  pivotTable: ReactNode;
  /** Recommended PivotTables. */
  recommendedPivots: ReactNode;
  /** Table, which opens Create Table. */
  table: ReactNode;
  /** Recommended Charts and the chart type drop-downs. */
  charts: ReactNode;
  /** Link, which opens Insert Hyperlink. */
  link: ReactNode;
  /** Comment, which starts a thread on the active cell. */
  comment: ReactNode;
  /** Header & Footer, which opens Page Setup on them. */
  headerFooter: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Tables">
        {pivotTable}
        {recommendedPivots}
        {table}
      </RibbonGroup>
      <RibbonGroup label="Charts">{charts}</RibbonGroup>
      <RibbonGroup label="Links">{link}</RibbonGroup>
      <RibbonGroup label="Comments">{comment}</RibbonGroup>
      <RibbonGroup label="Text">{headerFooter}</RibbonGroup>
    </>
  );
}
