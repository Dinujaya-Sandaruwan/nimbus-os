import {
  BringToFront,
  Columns3,
  FileText,
  Image,
  LayoutPanelLeft,
  Palette,
  Printer,
  RectangleHorizontal,
  Rows3,
  Scaling,
  SendToBack,
  SquareDashed,
} from 'lucide-react';

import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

const off = () => undefined;

/** Page Layout, in Excel's order: themes, page setup, scaling and sheet options. */
export function PageLayoutTab() {
  return (
    <>
      <RibbonGroup label="Themes">
        <Stub label="Themes" icon={<Palette size={22} />} size="large" />
        <Rows>
          <Stub label="Colors" showLabel />
          <Stub label="Fonts" showLabel />
          <Stub label="Effects" showLabel />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Page Setup">
        <Stub label="Margins" icon={<SquareDashed size={22} />} size="large" />
        <Stub label="Orientation" icon={<RectangleHorizontal size={22} />} size="large" />
        <Stub label="Size" icon={<FileText size={22} />} size="large" />
        <Stub label="Print Area" icon={<Printer size={22} />} size="large" />
        <Stub label="Breaks" icon={<Rows3 size={22} />} size="large" />
        <Stub label="Background" icon={<Image size={22} />} size="large" />
        <Stub label="Print Titles" icon={<Columns3 size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Scale to Fit">
        <Rows>
          <Stub label="Width" icon={<Scaling size={14} />} showLabel />
          <Stub label="Height" icon={<Scaling size={14} />} showLabel />
          <Stub label="Scale" icon={<Scaling size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Sheet Options">
        <Rows>
          <RibbonCheck label="Gridlines: View" checked disabled onChange={off} />
          <RibbonCheck label="Gridlines: Print" checked={false} disabled onChange={off} />
        </Rows>
        <Rows>
          <RibbonCheck label="Headings: View" checked disabled onChange={off} />
          <RibbonCheck label="Headings: Print" checked={false} disabled onChange={off} />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Arrange">
        <Rows>
          <Stub label="Bring Forward" icon={<BringToFront size={14} />} showLabel />
          <Stub label="Send Backward" icon={<SendToBack size={14} />} showLabel />
          <Stub label="Selection Pane" icon={<LayoutPanelLeft size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
    </>
  );
}
