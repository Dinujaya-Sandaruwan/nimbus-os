import {
  AppWindow,
  Columns2,
  Eye,
  EyeOff,
  FileText,
  Grid3x3,
  LayoutGrid,
  Search,
  Snowflake,
  SplitSquareHorizontal,
  Sheet,
  ZoomIn,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

const off = () => undefined;

export interface ViewTabProps {
  /** Workbook Views' buttons. */
  views?: ReactNode;
  /** Show's check boxes. */
  show?: ReactNode;
  /** Zoom's buttons. */
  zoom?: ReactNode;
  /** Window's buttons. */
  window?: ReactNode;
}

/**
 * View, in Excel's order. Each group's controls come in as a prop from the
 * feature that owns them; a group without one shows Excel's commands
 * greyed out.
 */
export function ViewTab({ views, show, zoom, window }: ViewTabProps) {
  return (
    <>
      <RibbonGroup label="Workbook Views">
        {views ?? (
          <>
            <Stub label="Normal" icon={<Sheet size={22} />} size="large" />
            <Stub label="Page Break Preview" icon={<LayoutGrid size={22} />} size="large" />
            <Stub label="Page Layout" icon={<FileText size={22} />} size="large" />
            <Stub label="Custom Views" icon={<Eye size={22} />} size="large" />
          </>
        )}
      </RibbonGroup>
      <RibbonGroup label="Show">
        {show ?? (
          <Rows>
            <RibbonCheck label="Gridlines" checked disabled onChange={off} />
            <RibbonCheck label="Formula Bar" checked disabled onChange={off} />
            <RibbonCheck label="Headings" checked disabled onChange={off} />
          </Rows>
        )}
      </RibbonGroup>
      <RibbonGroup label="Zoom">
        {zoom ?? (
          <>
            <Stub label="Zoom" icon={<ZoomIn size={22} />} size="large" />
            <Stub label="100%" icon={<Search size={22} />} size="large" />
            <Stub label="Zoom to Selection" icon={<Grid3x3 size={22} />} size="large" />
          </>
        )}
      </RibbonGroup>
      <RibbonGroup label="Window">
        {window ?? (
          <>
            <Stub label="New Window" icon={<AppWindow size={22} />} size="large" />
            <Stub label="Arrange All" icon={<Columns2 size={22} />} size="large" />
            <Stub label="Freeze Panes" icon={<Snowflake size={22} />} size="large" />
            <Rows>
              <Stub label="Split" icon={<SplitSquareHorizontal size={14} />} showLabel />
              <Stub label="Hide" icon={<EyeOff size={14} />} showLabel />
              <Stub label="Unhide" icon={<Eye size={14} />} showLabel />
            </Rows>
          </>
        )}
      </RibbonGroup>
    </>
  );
}
