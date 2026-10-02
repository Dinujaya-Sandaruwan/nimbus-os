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

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { activeSheetOf, useSheets } from '../../shared/store/store';

import { Stub } from './Stub';

const off = () => undefined;

/** Zoom's 100%, which works on the sheet showing. */
function HundredPercent() {
  const zoom = useSheets((state) => activeSheetOf(state).zoom);
  const setZoom = useSheets((state) => state.setZoom);
  const focus = useSheets((state) => state.focus);
  return (
    <RibbonButton
      label="100%"
      icon={<Search size={22} />}
      size="large"
      disabled={zoom === 100}
      tip="Zoom the sheet to 100%."
      onClick={() => {
        setZoom(100);
        focus();
      }}
    />
  );
}

/**
 * View, in Excel's order. Show's check boxes come in as a prop from the
 * features that own what they show.
 */
export function ViewTab({ show }: { show?: ReactNode }) {
  return (
    <>
      <RibbonGroup label="Workbook Views">
        <Stub label="Normal" icon={<Sheet size={22} />} size="large" />
        <Stub label="Page Break Preview" icon={<LayoutGrid size={22} />} size="large" />
        <Stub label="Page Layout" icon={<FileText size={22} />} size="large" />
        <Stub label="Custom Views" icon={<Eye size={22} />} size="large" />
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
        <Stub label="Zoom" icon={<ZoomIn size={22} />} size="large" />
        <HundredPercent />
        <Stub label="Zoom to Selection" icon={<Grid3x3 size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Window">
        <Stub label="New Window" icon={<AppWindow size={22} />} size="large" />
        <Stub label="Arrange All" icon={<Columns2 size={22} />} size="large" />
        <Stub label="Freeze Panes" icon={<Snowflake size={22} />} size="large" />
        <Rows>
          <Stub label="Split" icon={<SplitSquareHorizontal size={14} />} showLabel />
          <Stub label="Hide" icon={<EyeOff size={14} />} showLabel />
          <Stub label="Unhide" icon={<Eye size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
    </>
  );
}
