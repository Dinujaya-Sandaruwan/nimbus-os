import {
  ArrowDownAZ,
  ArrowDownZA,
  ArrowUpDown,
  Columns2,
  Combine,
  CopyMinus,
  Database,
  FileText,
  Filter,
  FilterX,
  Group,
  ListChecks,
  RefreshCw,
  ShieldCheck,
  Sigma,
  TrendingUp,
  Ungroup,
  Zap,
  CircleHelp,
} from 'lucide-react';

import type { ReactNode } from 'react';

import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

/**
 * Data, in Excel's order: getting data, sorting and filtering, data tools
 * and outline. The features' commands come in as slots; a command not
 * passed stays a greyed-out stub.
 */
export function DataTab({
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
  /** Sort A to Z and Sort Z to A, stacked. */
  quickSort?: ReactNode;
  /** Sort, which opens the Sort dialog. */
  sort?: ReactNode;
  /** Filter, which turns the AutoFilter on and off. */
  filter?: ReactNode;
  clearFilter?: ReactNode;
  reapplyFilter?: ReactNode;
  /** Advanced, which opens Advanced Filter. */
  advancedFilter?: ReactNode;
  flashFill?: ReactNode;
  removeDuplicates?: ReactNode;
  textToColumns?: ReactNode;
  dataValidation?: ReactNode;
  /** The Outline group: Group, Ungroup, Subtotal, Show and Hide Detail. */
  outline?: ReactNode;
  /** What-If Analysis, a menu of Scenario Manager, Goal Seek and Data Table. */
  whatIf?: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Get & Transform Data">
        <Stub label="Get Data" icon={<Database size={22} />} size="large" />
        <Rows>
          <Stub label="From Text/CSV" icon={<FileText size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Queries & Connections">
        <Stub label="Refresh All" icon={<RefreshCw size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Sort & Filter">
        {quickSort ?? (
          <Rows>
            <Stub label="Sort A to Z" icon={<ArrowDownAZ size={14} />} />
            <Stub label="Sort Z to A" icon={<ArrowDownZA size={14} />} />
          </Rows>
        )}
        {sort ?? <Stub label="Sort" icon={<ArrowUpDown size={22} />} size="large" />}
        {filter ?? <Stub label="Filter" icon={<Filter size={22} />} size="large" />}
        <Rows>
          {clearFilter ?? <Stub label="Clear" icon={<FilterX size={14} />} showLabel />}
          {reapplyFilter ?? <Stub label="Reapply" icon={<RefreshCw size={14} />} showLabel />}
          {advancedFilter ?? <Stub label="Advanced" icon={<Filter size={14} />} showLabel />}
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Data Tools">
        {textToColumns ?? (
          <Stub label="Text to Columns" icon={<Columns2 size={22} />} size="large" />
        )}
        <Rows>
          {flashFill ?? <Stub label="Flash Fill" icon={<Zap size={14} />} />}
          {removeDuplicates ?? <Stub label="Remove Duplicates" icon={<CopyMinus size={14} />} />}
          {dataValidation ?? <Stub label="Data Validation" icon={<ShieldCheck size={14} />} />}
        </Rows>
        <Rows>
          <Stub label="Consolidate" icon={<Combine size={14} />} />
          <Stub label="Relationships" icon={<ListChecks size={14} />} />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Forecast">
        {whatIf ?? <Stub label="What-If Analysis" icon={<CircleHelp size={22} />} size="large" />}
        <Stub label="Forecast Sheet" icon={<TrendingUp size={22} />} size="large" />
      </RibbonGroup>
      {outline ?? (
        <RibbonGroup label="Outline">
          <Stub label="Group" icon={<Group size={22} />} size="large" />
          <Stub label="Ungroup" icon={<Ungroup size={22} />} size="large" />
          <Stub label="Subtotal" icon={<Sigma size={22} />} size="large" />
        </RibbonGroup>
      )}
    </>
  );
}
