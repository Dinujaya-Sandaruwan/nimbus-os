import type { ReactNode } from 'react';

import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

/** Data, in Excel's order: refreshing, sorting and filtering, data tools and outline. */
export function DataTab({
  refreshAll,
  quickSort,
  sort,
  filter,
  clearFilter,
  reapplyFilter,
  advancedFilter,
  flashFill,
  removeDuplicates,
  textToColumns,
  dataValidation,
  outline,
  whatIf,
}: {
  /** Refresh All, which reads every PivotTable's source again. */
  refreshAll: ReactNode;
  /** Sort A to Z and Sort Z to A, stacked. */
  quickSort: ReactNode;
  /** Sort, which opens the Sort dialog. */
  sort: ReactNode;
  /** Filter, which turns the AutoFilter on and off. */
  filter: ReactNode;
  clearFilter: ReactNode;
  reapplyFilter: ReactNode;
  /** Advanced, which opens Advanced Filter. */
  advancedFilter: ReactNode;
  flashFill: ReactNode;
  removeDuplicates: ReactNode;
  textToColumns: ReactNode;
  dataValidation: ReactNode;
  /** The Outline group: Group, Ungroup, Subtotal, Show and Hide Detail. */
  outline: ReactNode;
  /** What-If Analysis, a menu of Scenario Manager, Goal Seek and Data Table. */
  whatIf: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Queries & Connections">{refreshAll}</RibbonGroup>
      <RibbonGroup label="Sort & Filter">
        {quickSort}
        {sort}
        {filter}
        <Rows>
          {clearFilter}
          {reapplyFilter}
          {advancedFilter}
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Data Tools">
        {textToColumns}
        <Rows>
          {flashFill}
          {removeDuplicates}
          {dataValidation}
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Forecast">{whatIf}</RibbonGroup>
      {outline}
    </>
  );
}
